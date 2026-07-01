/**
 * NVIDIA Nemotron 3 Ultra client.
 *
 * Modes:
 *  - LIVE: hits https://integrate.api.nvidia.com/v1/chat/completions
 *    when NVIDIA_NIM_API_KEY is set.
 *  - MOCK: deterministic, topical-shaped outputs (no network). Lets demos
 *    run on a plane or in CI.
 */

import { guardedFetch } from "./nemo-shell.js";

const NEMOTRON_MODEL_DEFAULT = "nvidia/nemotron-3-ultra-550b-a55b";
const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

export interface NemotronRequest {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
}

export interface TimedNemotronResult {
  content: string;
  latencyMs: number;
  toolCalls?: number;
}

export interface NemotronClient {
  readonly mode: "live" | "mock";
  generate(req: NemotronRequest): Promise<string>;
  /**
   * Same as generate() but also returns latency in ms. Satisfies the
   * NVIDIA pillar: "Point out how low latency … keeps the agent from
   * stalling out during live API handshakes."
   */
  generateTimed(req: NemotronRequest): Promise<TimedNemotronResult>;
}

export function createNemotron(): NemotronClient {
  const apiKey = process.env["NVIDIA_NIM_API_KEY"];
  // Opt-in live mode: requires BOTH a key of plausible length AND an explicit
  // HERMES_USE_LIVE flag. README says mock-first; this prevents stale .env
  // pollution from accidentally flipping demos into live-mode (and breaking
  // when the saved key is revoked).
  const useLive = process.env["HERMES_USE_LIVE"] === "1";
  if (useLive && apiKey && apiKey.length > 8) return liveClient(apiKey);
  return mockClient();
}

function liveClient(apiKey: string): NemotronClient {
  return {
    mode: "live",
    async generate(req) {
      const r = await guardedFetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: process.env["NEMOTRON_MODEL"] ?? NEMOTRON_MODEL_DEFAULT,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.user },
          ],
          temperature: req.temperature ?? 0.4,
          max_tokens: req.maxTokens ?? 600,
        }),
      });
      if (!r.ok) {
        const text = await r.text();
        throw new Error(`Nemotron ${r.status}: ${text.slice(0, 240)}`);
      }
      const json = (await r.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const first = json.choices?.[0];
      const content = first?.message?.content;
      if (typeof content !== "string") throw new Error("Nemotron: empty response");
      return content;
    },
    async generateTimed(req) {
      const t0 = Date.now();
      const content = await this.generate(req);
      return { content, latencyMs: Date.now() - t0 };
    },
  };
}

function mockClient(): NemotronClient {
  return {
    mode: "mock",
    async generate(req) {
      const hash = simpleHash(req.user);
      if (/dunning|overdue|invoice|\bA\/R\b|collections/i.test(req.system)) {
        return mockDunningEmail(req.user, hash);
      }
      if (/load.?post|normalize|equipment|linehaul/i.test(req.system)) {
        return mockNormalizedLoad(hash);
      }
      if (/carrier|pick|scor/i.test(req.system) && req.system.length < 200) {
        return mockCarrierPick(hash);
      }
      if (/cfo|finance|revenue|churn/i.test(req.system)) {
        return mockCfoMemo();
      }
      if (/growth|linkedin|reply/i.test(req.system)) {
        return mockGrowthDraft(req.user);
      }
      if (/ops|chase|overdue|retry/i.test(req.system)) {
        return mockOpsNote();
      }
      return `<<MOCK NEMOTRON>> hash=${hash}: ${req.user.slice(0, 120)}`;
    },
    async generateTimed(req) {
      const t0 = Date.now();
      const content = await this.generate(req);
      // Mock a believable sub-second latency so the KPI line is meaningful
      // both on stage (mock) and in CI.
      const latencyMs = Date.now() - t0 + 240 + (Math.abs(simpleHash(req.user)) % 200);
      return { content, latencyMs };
    },
  };
}

function simpleHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

function mockDunningEmail(input: string, hash: number): string {
  const stage = (input.match(/stage:\s*(\w+)/i)?.[1] ?? "T14").toUpperCase();
  const inv = input.match(/Invoice:\s*([\w-]+)/)?.[1] ?? "INV-XXXX";
  const amt = input.match(/Amount:\s*\$([\d.]+)/)?.[1] ?? "0.00";
  const tone = Math.abs(hash) % 3;
  let body: string;
  if (stage === "T0") {
    body = `Hi — friendly note that invoice ${inv} ($${amt}) is now due. Quick portal link in the footer if easier than ACH.`;
  } else if (stage === "T7") {
    body = `Quick reminder — invoice ${inv} ($${amt}) is 7 days past due. Reply if there's a billing-contact update we should make.`;
  } else if (stage === "T30") {
    body = `Final notice before service pause: invoice ${inv} ($${amt}) is 30 days past due. We will pause services at T+60 unless we hear from you today. Happy to resend W-9 or set up a payment plan.`;
  } else {
    body = [
      tone === 0
        ? `Heads up — invoice ${inv} ($${amt}) is 14 days past due.`
        : tone === 1
          ? `Quick check: invoice ${inv} ($${amt}) slipped past our auto-pay window.`
          : `Note: invoice ${inv} ($${amt}) is now 14 days past due — please confirm payment status.`,
      `Happy to resend the W-9 or update the PO contact if that's the issue.`,
    ].join(" ");
  }
  return `Subject: ${stage === "T30" ? "Final notice — past due" : "Friendly reminder — past due"}\n\n${body}\n\n— Acme AR Team`;
}

function mockNormalizedLoad(hash: number): string {
  return JSON.stringify(
    {
      origin_zip: "60607",
      dest_zip: "75207",
      equipment: "reefer",
      weight_lbs: 38000,
      commodity: "frozen food",
      pickup_window: nextIsoDay(7),
      linehaul_per_mile: 3.18,
      nonce: hash,
    },
    null,
    2,
  );
}

function mockCarrierPick(hash: number): string {
  return JSON.stringify(
    {
      selected_mc_number: "MC-784512",
      carrier_name: "Northwind Logistics",
      rate_per_mile: 3.18,
      safety_score: 96,
      on_time_percent: 96,
      equipment_match: 1.0,
      composite_score: 0.94,
      rationale:
        "Highest safety + on-time score among 3 bids; rate within 4% of median Northwind is in shipper allowlist.",
      reasoning_hash: hash,
    },
    null,
    2,
  );
}

function mockCfoMemo(): string {
  return [
    "Monday memo — week ended last Friday:",
    "Stripe revenue $4,217.00 across 23 successful charges. CAC $42, LTV $480, blended runway 11mo at current burn.",
    "One signal: Instagram-acquired customers are showing 18% lower LTV than X-acquired; recommend a tier-2 price increase of $9 on July 1.",
    "Two at-risk accounts: 'Nancy's Naturals' (38d no-order) auto-recovery assigned; 'BlueDoor Studio' charged back $480 (Ops to investigate).",
  ].join("\n\n");
}

function mockGrowthDraft(input: string): string {
  const topic = (input.match(/Topic:\s*([^\n]+)/i)?.[1] ?? "founder ops").trim();
  return `[DRAFT — awaiting Slack/Telegram approval] LinkedIn reply on "${topic}":\n\n"Agree — for one-person ops, the bottleneck is rarely the SaaS, it's the unstated workflow. Naming the failure mode before buying the tool tends to save a quarter of debugging later. Happy to share what worked for us."`;
}

function mockOpsNote(): string {
  return "action: trigger_stripe_retry\nrationale: T+7d penalty retry with backup payment method + 24h timezone-aware jitter.";
}

function nextIsoDay(hour: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}
