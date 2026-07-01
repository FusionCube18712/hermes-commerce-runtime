/**
 * Nous Hermes reasoning client — the NousResearch pillar, for real.
 *
 * Modes:
 *  - LIVE: hits the Nous Portal inference API
 *    (https://inference-api.nousresearch.com/v1/chat/completions, an
 *    OpenAI-compatible endpoint) with a real Hermes model and asks it to
 *    return a structured think -> act -> observe plan as JSON.
 *  - MOCK: deterministic plan (no network) so demos run with zero keys.
 *
 * This replaces the previous "Nous pillar = a withRetry() around a fake
 * 500". The retry loop is still the *observe -> recover* half of the loop;
 * Hermes now supplies the *think -> act* half with an actual model verdict.
 *
 * Refs:
 *  - Nous Portal endpoint + Hermes-4 model ids:
 *    https://hermes-agent.nousresearch.com/docs/integrations/nous-portal
 */

import { guardedFetch } from "./nemo-shell.js";

const ENDPOINT = "https://inference-api.nousresearch.com/v1/chat/completions";
const HERMES_MODEL_DEFAULT = "Hermes-4-405B";

export interface HermesObservation {
  /** Role the planner is playing, e.g. "B2B accounts-receivable agent". */
  readonly role: string;
  /** What the agent currently knows — the observation half of the loop. */
  readonly observation: string;
  /** The decision space, e.g. ["charge", "escalate", "wait"]. */
  readonly options?: readonly string[];
}

export interface HermesPlan {
  /** The model's reasoning. */
  readonly thought: string;
  /** The chosen next action (ideally one of `options`). */
  readonly action: string;
  /** Why this action over the alternatives. */
  readonly rationale: string;
  readonly latencyMs: number;
  readonly mode: "live" | "mock";
  readonly model: string;
}

export interface HermesClient {
  readonly mode: "live" | "mock";
  readonly model: string;
  /** One think -> act step. Never throws — falls back to a mock plan on any error. */
  reason(obs: HermesObservation): Promise<HermesPlan>;
}

const PLANNER_SYSTEM =
  "You are the planning core of an autonomous commerce agent operating under " +
  "strict spend and safety limits. Given the role, current observation, and " +
  "allowed options, decide the single best next action. Respond with ONLY a " +
  'JSON object: {"thought": string, "action": string, "rationale": string}. ' +
  "Pick `action` from the options when provided. No prose outside the JSON.";

function buildUser(obs: HermesObservation): string {
  const opts = obs.options?.length ? `\nOptions: ${obs.options.join(", ")}` : "";
  return `Role: ${obs.role}\nObservation: ${obs.observation}${opts}`;
}

export function createHermes(): HermesClient {
  const apiKey = process.env["NOUS_API_KEY"];
  const useLive = process.env["HERMES_USE_LIVE"] === "1";
  const model = process.env["NOUS_MODEL"] ?? HERMES_MODEL_DEFAULT;
  if (useLive && apiKey && apiKey.length > 8) return liveClient(apiKey, model);
  return mockClient(model);
}

function liveClient(apiKey: string, model: string): HermesClient {
  const fallback = mockClient(model);
  return {
    mode: "live",
    model,
    async reason(obs) {
      const t0 = Date.now();
      try {
        const r = await guardedFetch(ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: PLANNER_SYSTEM },
              { role: "user", content: buildUser(obs) },
            ],
            temperature: 0.3,
            max_tokens: 400,
          }),
        });
        if (!r.ok) {
          const fb = await fallback.reason(obs);
          return { ...fb, mode: "live", latencyMs: Date.now() - t0, rationale: `live ${r.status}; mock plan: ${fb.rationale}` };
        }
        const json = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = json.choices?.[0]?.message?.content ?? "";
        const parsed = parsePlan(content);
        return {
          thought: parsed.thought,
          action: parsed.action,
          rationale: parsed.rationale,
          latencyMs: Date.now() - t0,
          mode: "live",
          model,
        };
      } catch (err) {
        const fb = await fallback.reason(obs);
        return { ...fb, mode: "live", latencyMs: Date.now() - t0, rationale: `live error (${String(err).slice(0, 80)}); mock plan: ${fb.rationale}` };
      }
    },
  };
}

/** Best-effort JSON extraction from a model completion. */
function parsePlan(content: string): { thought: string; action: string; rationale: string } {
  const match = content.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const obj = JSON.parse(match[0]) as Partial<{ thought: string; action: string; rationale: string }>;
      return {
        thought: obj.thought ?? content.slice(0, 160),
        action: obj.action ?? "proceed",
        rationale: obj.rationale ?? "(model returned no rationale)",
      };
    } catch {
      /* fall through to raw-text plan */
    }
  }
  return { thought: content.slice(0, 160) || "(empty)", action: "proceed", rationale: "unstructured model output" };
}

function mockClient(model: string): HermesClient {
  return {
    mode: "mock",
    model,
    async reason(obs) {
      const t0 = Date.now();
      const action = obs.options?.[0] ?? "proceed";
      const latencyMs = Date.now() - t0 + 180 + (Math.abs(hash(obs.observation)) % 120);
      return {
        thought: `Observation parsed: ${obs.observation.slice(0, 120)}. Constraints (spend caps, safety gate) hold; the lowest-regret move is to ${action}.`,
        action,
        rationale: `Selected '${action}' as the safe, in-policy next step for a ${obs.role}.`,
        latencyMs,
        mode: "mock",
        model,
      };
    },
  };
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}
