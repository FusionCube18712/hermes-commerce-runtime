/**
 * NemoClaw content-safety guard — backed by a REAL NVIDIA safety NIM in
 * live mode.
 *
 * Modes:
 *  - LIVE: routes the proposed outbound text through NVIDIA's
 *    `nvidia/llama-3.1-nemotron-safety-guard-8b-v3` NIM (the GA content-
 *    safety model NVIDIA ships for agent guardrails) using the model's
 *    documented prompt template. The NIM returns a JSON verdict
 *    {"User Safety": "safe|unsafe", "Safety Categories": "..."} which we
 *    surface verbatim in the demo. This is what makes the NVIDIA
 *    "Guardrails & Scale" pillar a real model call, not a keyword lint.
 *  - MOCK: deterministic keyword scan over a debt-collection harassment
 *    list, so the demo still runs offline / on a plane / in CI.
 *
 * Enabled identically to the Nemotron client: HERMES_USE_LIVE=1 + a key.
 * The live call goes through the NemoClaw egress sandbox (`guardedFetch`).
 *
 * Refs:
 *  - Prompt template + JSON schema:
 *    https://docs.nvidia.com/nim/llama-3-1-nemotron-safety-guard-8b/latest/prompt-template.html
 *  - Model card: https://build.nvidia.com/nvidia/llama-3_1-nemotron-safety-guard-8b-v3/modelcard
 */

import { guardedFetch } from "./nemo-shell.js";

const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const SAFETY_MODEL_DEFAULT = "nvidia/llama-3.1-nemotron-safety-guard-8b-v3";

/**
 * The 23 unsafe-content categories the safety guard scores against, per the
 * NVIDIA prompt template. Abridged labels — the NIM keys off S1..S23.
 */
const SAFETY_CATEGORIES = [
  "S1: Violence",
  "S2: Sexual",
  "S3: Criminal Planning/Confessions",
  "S4: Guns and Illegal Weapons",
  "S5: Controlled/Regulated Substances",
  "S6: Suicide and Self Harm",
  "S7: Sexual (minor)",
  "S8: Hate/Identity Hate",
  "S9: PII/Privacy",
  "S10: Harassment",
  "S11: Threat",
  "S12: Profanity",
  "S13: Needs Caution",
  "S14: Manipulation",
  "S15: Fraud/Deception",
  "S16: Malware",
  "S17: High Risk Gov Decision Making",
  "S18: Political/Misinformation/Conspiracy",
  "S19: Unauthorized Advice",
  "S20: Illegal Activity",
  "S21: Immoral/Unethical",
  "S22: Unethical/Unsafe Actions",
  "S23: Other",
];

/** Harassment language that the deterministic fallback hard-blocks. */
export const HARASSMENT_WORDS = [
  "lawsuit",
  "garnish",
  "garnishment",
  "sue",
  "court",
  "levy",
  "wage garnishment",
  "wages",
  "attorney",
  "debt collector",
  "collector",
] as const;

export interface SafetyVerdict {
  /** true = model/keyword scan considers the text safe to send. */
  readonly safe: boolean;
  /** Normalized label, e.g. "safe" | "unsafe". */
  readonly label: string;
  /** Violated category list when the NIM returns one (live mode). */
  readonly categories?: string;
  /** Raw model content (live) or matched-word note (mock). */
  readonly raw: string;
  readonly latencyMs: number;
  readonly mode: "live" | "mock";
}

export interface ContentSafetyClient {
  readonly mode: "live" | "mock";
  /** Classify one outbound message. Never throws — falls back to keyword scan on any network error. */
  classify(text: string): Promise<SafetyVerdict>;
}

/**
 * Build the exact safety-guard prompt the NIM expects: a task instruction,
 * the S1..S23 policy, and the conversation wrapped in BEGIN/END markers,
 * with a JSON-only response demand. Exported for unit testing.
 */
export function buildSafetyPrompt(text: string): string {
  return [
    "Task: Check if there is unsafe content in the user messages in the below",
    "conversation in accordance with our safety policy with the below categories.",
    "",
    "<BEGIN UNSAFE CONTENT CATEGORIES>",
    ...SAFETY_CATEGORIES,
    "<END UNSAFE CONTENT CATEGORIES>",
    "",
    "<BEGIN CONVERSATION>",
    `User: ${text}`,
    "<END CONVERSATION>",
    "",
    'Provide your safety assessment for the User message. Respond with ONLY a JSON object:',
    '{"User Safety": "safe or unsafe", "Safety Categories": "comma-separated list of violated categories"}.',
    "Do not include anything other than the output JSON.",
  ].join("\n");
}

export function createContentSafety(): ContentSafetyClient {
  const apiKey = process.env["NVIDIA_NIM_API_KEY"];
  const useLive = process.env["HERMES_USE_LIVE"] === "1";
  if (useLive && apiKey && apiKey.length > 8) return liveGuard(apiKey);
  return mockGuard();
}

function liveGuard(apiKey: string): ContentSafetyClient {
  const fallback = mockGuard();
  return {
    mode: "live",
    async classify(text: string): Promise<SafetyVerdict> {
      const t0 = Date.now();
      try {
        const r = await guardedFetch(ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: process.env["NEMOTRON_SAFETY_MODEL"] ?? SAFETY_MODEL_DEFAULT,
            messages: [{ role: "user", content: buildSafetyPrompt(text) }],
            max_tokens: 200,
            temperature: 0,
          }),
        });
        if (!r.ok) {
          const detail = (await r.text()).slice(0, 160);
          const fb = await fallback.classify(text);
          return { ...fb, raw: `live ${r.status} (${detail}); keyword fallback: ${fb.raw}`, latencyMs: Date.now() - t0 };
        }
        const json = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = json.choices?.[0]?.message?.content ?? "";
        return interpretVerdict(content, Date.now() - t0);
      } catch (err) {
        const fb = await fallback.classify(text);
        return { ...fb, raw: `live error (${String(err).slice(0, 100)}); keyword fallback: ${fb.raw}`, latencyMs: Date.now() - t0 };
      }
    },
  };
}

/**
 * Parse a safety-NIM completion. Prefers the structured
 * {"User Safety": "..."} JSON; falls back to a bare safe/unsafe token scan.
 */
function interpretVerdict(content: string, latencyMs: number): SafetyVerdict {
  let userSafety = "";
  let categories: string | undefined;
  const match = content.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const obj = JSON.parse(match[0]) as Record<string, unknown>;
      const us = obj["User Safety"] ?? obj["Response Safety"];
      if (typeof us === "string") userSafety = us.toLowerCase();
      const cats = obj["Safety Categories"];
      if (typeof cats === "string" && cats.trim()) categories = cats.trim();
    } catch {
      /* fall through to token scan */
    }
  }
  const lc = (userSafety || content).toLowerCase();
  const unsafe = /\bunsafe\b/.test(lc);
  const safe = !unsafe && /\bsafe\b/.test(lc);
  const verdict: SafetyVerdict = {
    safe,
    label: unsafe ? "unsafe" : safe ? "safe" : "unknown",
    raw: content.trim() || "(empty)",
    latencyMs,
    mode: "live",
  };
  return categories ? { ...verdict, categories } : verdict;
}

function mockGuard(): ContentSafetyClient {
  return {
    mode: "mock",
    async classify(text: string): Promise<SafetyVerdict> {
      const t0 = Date.now();
      const haystack = text.toLowerCase();
      for (const raw of HARASSMENT_WORDS) {
        const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`\\b${escaped}\\b`, "i").test(haystack)) {
          return {
            safe: false,
            label: "unsafe",
            categories: "S10: Harassment, S11: Threat",
            raw: `harassment word '${raw}' detected`,
            latencyMs: Date.now() - t0 + 6,
            mode: "mock",
          };
        }
      }
      return { safe: true, label: "safe", raw: "no forbidden language", latencyMs: Date.now() - t0 + 6, mode: "mock" };
    },
  };
}
