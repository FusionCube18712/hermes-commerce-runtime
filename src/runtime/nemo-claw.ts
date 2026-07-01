import type { PolicyContext, USDCents } from "./types.js";

/**
 * Factory: build a velocity-check Policy for one rail.
 *
 * Reads `ctx.recentSpendForRail` (cents) + `ctx.velocityWindowMs` (ms)
 * and refuses the dispatch if `recentSpend + amount > cap` over the
 * dispatch window. The `cap` is per-rail; `projectId` is surfaced in the
 * rule id so audits can attribute, e.g. `helm.sms.velocity.v1`.
 *
 * Council Ada-Lovelace verdict: this addresses the case where the legacy
 * `spendCaps` evaluated each call in isolation, allowing $400 × 2 in a
 * row to slip through despite an effective $800 spend.
 */
export function velocityCheck(opts: {
  idPrefix: string;
  rail: string;
  cap: USDCents;
  windowHumanLabel: string;
}): Policy {
  const { idPrefix, rail, cap, windowHumanLabel } = opts;
  return {
    id: `${idPrefix}.${slug(rail)}.velocity.v1`,
    description: `Deny ${rail} if rolling ${windowHumanLabel} spend > ${formatUSD(cap)}`,
    check(ctx: PolicyContext): PolicyResult {
      if (ctx.rail !== rail) return { allowed: true, severity: "ok" };
      const prior = (ctx.recentSpendForRail ?? 0) as number;
      const next = (prior as number) + (ctx.amount as number);
      if (next > (cap as number)) {
        return {
          allowed: false,
          severity: "deny",
          reason: `${rail} ${windowHumanLabel} spend would exceed ${formatUSD(cap)} (prior=${formatUSD(prior as USDCents)} + next=${formatUSD(ctx.amount)} = ${formatUSD(next as USDCents)})`,
        };
      }
      return { allowed: true, severity: "ok" };
    },
  };
}

function slug(s: string): string {
  return s.replace(/[^a-z0-9]+/gi, "-").toLowerCase().replace(/^-|-$/g, "");
}

function formatUSD(c: number | USDCents): string {
  return `$${((c as number) / 100).toFixed(2)}`;
}

/**
 * A single policy's verdict against one context.
 * Backwards-compatible shape — singular `reason`. Engine aggregates via
 * `allReasons` so operators see every reason a transaction failed at once
 * rather than re-running the gate after each fix.
 */
export interface PolicyResult {
  readonly allowed: boolean;
  readonly reason?: string;
  readonly severity: "ok" | "warn" | "deny";
  /** Aggregated deny reasons across ALL policies in the engine. */
  readonly allReasons?: readonly string[];
  /** Rule id that produced the FIRST deny, if any. */
  readonly primaryRule?: string;
  /** Every rule that fired a deny (id → reason). */
  readonly denials?: readonly { rule: string; reason: string }[];
}

export interface Policy {
  readonly id: string;
  readonly description: string;
  check(ctx: PolicyContext): PolicyResult;
}

/**
 * NemoClaw-style deterministic policy engine.
 *
 * - Policies return ok / warn / deny.
 * - Deny short-circuits the entire evaluation (legacy single-deny mode).
 * - Warn is recorded but does not block.
 *
 * Use `evaluateAll()` to accumulate ALL deny reasons instead — operators
 * see the full surface of why a transaction failed in one shot.
 *
 * The runtime calls evaluate() (or evaluateAll) before any external
 * action; nothing happens outside of the gate.
 */
export class PolicyEngine {
  readonly policies: readonly Policy[];

  constructor(policies: readonly Policy[]) {
    this.policies = policies;
  }

  /** First-deny-wins. Legacy mode for single-policy-shape callers. */
  evaluate(ctx: PolicyContext): PolicyResult {
    let worstWarn: PolicyResult = { allowed: true, severity: "ok" };
    for (const p of this.policies) {
      const r = p.check(ctx);
      if (r.severity === "deny") return r;
      if (r.severity === "warn") worstWarn = r;
    }
    return worstWarn;
  }

  /**
   * Aggregate mode — evaluates EVERY policy and returns every deny reason
   * in one shot. Fixes the "first-deny trial-and-error" loop operators get
   * with the legacy `evaluate()`. Applies the council's Linus verdict.
   */
  evaluateAll(ctx: PolicyContext): PolicyResult {
    let worstWarn: PolicyResult = { allowed: true, severity: "ok" };
    const denials: { rule: string; reason: string }[] = [];
    for (const p of this.policies) {
      const r = p.check(ctx);
      if (r.severity === "deny") {
        denials.push({ rule: p.id, reason: r.reason ?? p.id });
      } else if (r.severity === "warn") {
        worstWarn = r;
      }
    }
    if (denials.length > 0) {
      return {
        allowed: false,
        severity: "deny",
        primaryRule: denials[0]!.rule,
        denials,
        allReasons: denials.map((d) => `${d.rule}: ${d.reason}`),
        reason: denials[0]!.reason,
      };
    }
    return worstWarn;
  }
}
