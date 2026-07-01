/**
 * Hermes-style runtime loop.
 *
 * The orchestrator drives actions through `runtime.tick`, which evaluates
 * NemoClaw policy before any external call. Default-safe: if any policy
 * returns severity="deny", nothing happens outside the audit ledger.
 */

import type { NemotronClient } from "./nemotron.js";
import type { StripeKit } from "./stripe-kit.js";
import type { Ledger } from "./ledger.js";
import { type Policy, PolicyEngine } from "./nemo-claw.js";
import type { Earning, LedgerEntry, LedgerRow, PolicyContext, Provision, Spend, USDCents } from "./types.js";

export interface DigestEntry {
  rule: string;
  attemptedAction: string;
  reason: string;
}

export interface DigestOptions {
  /** Hours back to include. Defaults to 24. */
  windowHours?: number;
  /** Max rows to return (protects LLM context). Defaults to 50. */
  limit?: number;
  /**
   * Ledger kinds to surface in the digest. Defaults to `{"policy-deny"}`
   * so existing callers see the original Helm "deny-only" digest.
   * Pass a wider set to include `provision`, `earn`, or `spend` items —
   * they surface as `rule:"founder-decision"` rows.
   */
  includeKinds?: ReadonlySet<LedgerEntry["kind"]>;
  /**
   * Lower-bound ISO timestamp — exclude rows with `ts < afterTs`. Use
   * `new Date(Date.now() - skipSelfMs).toISOString()` to drop digest
   * events that the agent emitted on the same tick (e.g. provisions
   * already committed in step ①).
   */
  afterTs?: string;
}

export interface Runtime {
  readonly nemotron: NemotronClient;
  readonly stripe: StripeKit;
  readonly ledger: Ledger;
  /** Gate an arbitrary action proposal against a single policy rule. */
  gateOne(policy: Policy, ctx: PolicyContext): GateResult;
  /** Approve a proposed action against a policy set; aggregates deny reasons. */
  evaluate(policies: readonly Policy[], ctx: PolicyContext): GateResult;
  earn(input: Earning, policies: readonly Policy[]): Promise<GateResult>;
  spend(input: Spend, policies: readonly Policy[]): Promise<GateResult>;
  /**
   * Provision an external resource behind the policy set. `ctxOverride` merges
   * into the evaluated PolicyContext — e.g. pass `{ mcAuthorityVerified: true }`
   * once a carrier's FMCSA authority has cleared, so a verification-gated rail
   * (a per-load Issuing fuel card) can only be stood up after the check passes.
   */
  provision(input: Provision, policies: readonly Policy[], ctxOverride?: Partial<PolicyContext>): Promise<GateResult>;
  /** Compile a bounded daily digest of pending approvals from the ledger. */
  compileDailyDigest(opts?: DigestOptions): DigestEntry[];
  /**
   * Sum of `kind:"spend"` rows on `rail` over the trailing window. Powers
   * `velocityCheck`-style policies (council Ada verdict): blocks $400×2 in
   * a row because each call was previously evaluated in isolation. Returns
   * USD cents.
   */
  recentSpendForRail(rail: string, windowMs?: number): USDCents;
  /**
   * Compute approximate Stripe fee (cents) for a charge of `amountCents`
   * at the standard US card rate (2.9% + 30¢). Returns a Spend row that
   * the caller can `ledger.append` directly. Lets projects attach
   * Stripe-native spend rows so the "earn + spend + provision" rubric
   * is genuinely three-of-three, not two-of-three with off-Stripe rail.
   */
  stripeFeeSpendRow(input: { id: string; destination?: string; memo: string; amountCents: number; occurredAt: string }): Spend;
}

export interface GateResult {
  readonly allowed: boolean;
  readonly reasons: readonly string[];
  readonly externalRef?: string;
}

export function buildRuntime(opts: {
  nemotron: NemotronClient;
  stripe: StripeKit;
  ledger: Ledger;
}): Runtime {
  const { nemotron, stripe, ledger } = opts;

/**
 * Approximate US card fee: 2.9% + 30¢.
 * Round to the nearest cent because Stripe ledger rows are integer cents.
 */
function computeStripeFeeCents(amountCents: number): USDCents {
  const pct = Math.round(amountCents * 0.029);
  return (pct + 30) as USDCents;
}

/**
 * One-line summary of a non-deny ledger row for the daily digest.
 */
function summarize(row: LedgerRow): string {
  const p = row.payload;
  if (p.kind === "earn") return `earn ${formatCents(p.entry.amount)} via ${p.entry.source}: ${p.entry.memo}`;
  if (p.kind === "spend") return `spend ${formatCents(p.entry.amount)} on ${p.entry.rail}: ${p.entry.memo}`;
  if (p.kind === "provision") return `provision ${p.entry.resource} for ${p.entry.tenantId} (ref=${p.entry.externalRef ?? "n/a"})`;
  return "unknown kind";
}

function formatCents(c: number): string {
  return `$${(c / 100).toFixed(2)}`;
}

  /**
   * Write an aggregated policy-deny row to the ledger so the audit log
   * preserves every rule that fired (Linus verdict). One ledger row per
   * failed transaction — but with the full surface of why.
   */
  function recordDeny(
    policies: readonly Policy[],
    ctx: PolicyContext,
    evalResult: { primaryRule?: string; denials?: readonly { rule: string; reason: string }[]; reason?: string },
  ): void {
    const denials = evalResult.denials ?? [];
    // Loud guard: a caller-facing "denied" verdict with no deny reasons
    // is an engine bug (would silently lose the audit row). Throw rather
    // than swallow. Reviewer verdict #9.
    if (denials.length === 0) {
      throw new Error(
        `recordDeny called with no denials — engine returned deny-level verdict but produced no reasons. ` +
        `ctx.rail=${ctx.rail} primaryRule=${evalResult.primaryRule ?? "(none)"}`,
      );
    }
    const primaryRule = evalResult.primaryRule ?? policies[0]?.id ?? "(unknown)";
    const primaryReason =
      denials.find((d) => d.rule === primaryRule)?.reason ??
      evalResult.reason ??
      denials[0]!.reason;
    ledger.append({
      kind: "policy-deny",
      primaryRule,
      attemptedAction: ctx.rail,
      reason: primaryReason,
      rules: denials,
      reasons: denials.map((d) => `${d.rule}: ${d.reason}`),
    });
  }

  return {
    nemotron,
    stripe,
    ledger,
    gateOne(policy, ctx) {
      const r = policy.check(ctx);
      if (r.severity === "deny" || !r.allowed) {
        ledger.append({
          kind: "policy-deny",
          primaryRule: policy.id,
          attemptedAction: ctx.rail,
          reason: r.reason ?? "denied",
          rules: [{ rule: policy.id, reason: r.reason ?? "denied" }],
          reasons: [r.reason ?? policy.id],
        });
        return { allowed: false, reasons: [r.reason ?? policy.id] };
      }
      return { allowed: true, reasons: [r.reason ?? "ok"] };
    },
    evaluate(policies, ctx) {
      const engine = new PolicyEngine(policies);
      // Aggregate mode per the council's Linus verdict — capture every
      // deny reason so the operator sees the full failure surface.
      const r = engine.evaluateAll(ctx);
      if (!r.allowed || r.severity === "deny") {
        recordDeny(policies, ctx, r);
        const fallback = policies[0]?.id ?? "(unknown)";
        return {
          allowed: false,
          reasons: r.allReasons && r.allReasons.length > 0 ? r.allReasons : [r.reason ?? fallback],
        };
      }
      return { allowed: true, reasons: r.reason ? [r.reason] : ["ok"] };
    },
    async earn(input, policies) {
      const ctx: PolicyContext = {
        tenantId: input.id,
        amount: input.amount,
        rail: input.source,
        businessOnly: true,
      };
      const verdict = this.evaluate(policies, ctx);
      if (!verdict.allowed) return verdict;
      let charge;
      try {
        charge = await stripe.chargeCustomer(input.source, input.amount, input.memo);
      } catch (err) {
        return { allowed: false, reasons: [`stripe.charge failed: ${(err as Error).message}`] };
      }
      ledger.append({ kind: "earn", entry: input });
      return { allowed: true, reasons: [`stripe.charge:${charge.id}`], externalRef: charge.id };
    },
    async spend(input, policies) {
      const ctx: PolicyContext = {
        tenantId: input.id,
        amount: input.amount,
        rail: input.rail,
      };
      const verdict = this.evaluate(policies, ctx);
      if (!verdict.allowed) return verdict;
      let externalRef: string | undefined;
      try {
        externalRef =
          input.rail === "stripe-connect-payout"
            ? (await stripe.transferToConnect(input.destination, input.amount, input.memo)).id
            : input.rail === "stripe-issuing-card"
              ? (await stripe.createIssuingCard("acct_" + input.id, input.memo, input.amount)).id
              : (await stripe.chargeCustomer(input.destination, input.amount, input.memo)).id;
      } catch (err) {
        return { allowed: false, reasons: [`stripe failed: ${(err as Error).message}`] };
      }
      ledger.append({ kind: "spend", entry: input });
      return { allowed: true, reasons: [`stripe:${externalRef}`], externalRef };
    },
    async provision(input, policies, ctxOverride) {
      const ctx: PolicyContext = {
        tenantId: input.tenantId,
        amount: 0 as USDCents,
        rail: input.resource,
        businessOnly: true,
        ...ctxOverride,
      };
      const verdict = this.evaluate(policies, ctx);
      if (!verdict.allowed) return verdict;
      let externalRef: string | undefined;
      if (input.resource === "stripe-connect-subaccount") {
        const acct = await stripe.createConnectSubAccount(input.tenantId, input.resource);
        externalRef = acct.id;
      } else if (input.resource === "stripe-issuing-card") {
        const card = await stripe.createIssuingCard("acct_" + input.tenantId, input.resource, 50_000);
        externalRef = card.id;
      }
      ledger.append({
        kind: "provision",
        entry: { ...input, externalRef },
      });
      return { allowed: true, reasons: [externalRef ?? "ok"], externalRef };
    },
    /**
     * Materialize Helm's "single daily approval digest (3-5, not 27)"
     * feature by reading the append-only ledger backwards and surfacing
     * the policy-deny rows within the configured window. Stateless
     * (thinker verdict): the ledger is the only source of truth, so a
     * transient crash can never lose pending approvals.
     */
    compileDailyDigest(opts) {
      const windowHours = opts?.windowHours ?? 24;
      const limit = opts?.limit ?? 50;
      const includeKinds = opts?.includeKinds ?? new Set<LedgerEntry["kind"]>(["policy-deny"]);
      const since = Date.now() - windowHours * 3_600_000;
      const afterMs = opts?.afterTs ? Date.parse(opts.afterTs) : -Infinity;
      const rows = ledger.read().slice().reverse(); // newest-first
      const out: DigestEntry[] = [];
      let truncated = 0;
      for (const row of rows) {
        if (out.length >= limit) {
          truncated++;
          continue;
        }
        const tsMs = Date.parse(row.ts);
        if (tsMs < since || tsMs < afterMs) continue;
        if (!includeKinds.has(row.payload.kind)) continue;
        if (row.payload.kind === "policy-deny") {
          out.push({
            rule: row.payload.primaryRule,
            attemptedAction: row.payload.attemptedAction,
            reason: row.payload.reason,
          });
        } else {
          // Non-deny items: surface as a generic founder-decision row so
          // the digest is the real "3–5 approvals, not 27" promise — not
          // a deny-only subset (council verdict, Helm gap).
          out.push({
            rule: "founder-decision",
            attemptedAction: row.payload.kind,
            reason: summarize(row),
          });
        }
      }
      if (truncated > 0) out.push({ rule: "...truncated", attemptedAction: "summary", reason: `…and ${truncated} more approvals older than 24 h` });
      return out;
    },
    recentSpendForRail(rail, windowMs) {
      const win = windowMs ?? 7 * 24 * 3_600_000;
      const since = Date.now() - win;
      let total = 0;
      for (const row of ledger.read()) {
        if (Date.parse(row.ts) < since) continue;
        if (row.payload.kind !== "spend") continue;
        if ((row.payload.entry.rail as string) !== rail) continue;
        total += row.payload.entry.amount as number;
      }
      return total as USDCents;
    },
    stripeFeeSpendRow(input) {
      const fee = computeStripeFeeCents(input.amountCents);
      return {
        id: input.id,
        destination: input.destination ?? "stripe-fee",
        rail: "raw-stripe-fee",
        amount: fee,
        occurredAt: input.occurredAt,
        memo: input.memo,
      };
    },
  };
}
