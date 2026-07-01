// Core types shared across all 3 projects.
//
// v0.3 — applied council + thinker feedback:
//   - Hash envelope inner field renamed `entry` → `payload` so callers
//     read `row.payload.kind` and `row.payload.entry.amount` (no stutter)
//   - Policy-deny event enriched with `reasons[]` and `rules[]` so the
//     aggregated deny output of `PolicyEngine.evaluateAll` survives in
//     the audit log rather than collapsing to the first match.

export type USDCents = number & { readonly __brand: "USDCents" };
export const cents = (n: number): USDCents => n as USDCents;

export interface Earning {
  readonly id: string;
  readonly source: "stripe-checkout" | "stripe-subscription" | "stripe-connect";
  readonly amount: USDCents;
  readonly occurredAt: string;
  readonly memo: string;
}

export interface Spend {
  readonly id: string;
  readonly destination: string;
  readonly rail:
    | "stripe-connect-payout"
    | "stripe-issuing-card"
    | "twilio-sms"
    | "postmark-domain"
    | "lob-letters"
    | "dat-credits"
    | "mapbox"
    | "raw-stripe-fee";
  readonly amount: USDCents;
  readonly occurredAt: string;
  readonly memo: string;
}

export interface Provision {
  readonly id: string;
  readonly resource:
    | "stripe-connect-subaccount"
    | "stripe-issuing-card"
    | "twilio-phone-number"
    | "postmark-domain"
    | "resend-domain"
    | "stripe-invoice"
    | "stripe-payment-link"
    | "dat-credit"
    | "mapbox-key";
  readonly tenantId: string;
  readonly occurredAt: string;
  readonly externalRef?: string;
}

/**
 * The actual ledger event. The policy-deny variant carries an ARRAY of
 * reasons/rules so the engine's accumulated deny output is preserved
 * end-to-end (rather than collapsing to the first match).
 */
export type LedgerEntry =
  | { kind: "earn"; entry: Earning }
  | { kind: "spend"; entry: Spend }
  | { kind: "provision"; entry: Provision }
  | {
      kind: "policy-deny";
      primaryRule: string;
      attemptedAction: string;
      reason: string;
      /** Aggregated across ALL policies in the engine (Linus verdict). */
      reasons: readonly string[];
      /** Every rule that fired a deny (id → reason). */
      rules: readonly { rule: string; reason: string }[];
    };

/**
 * Hash-chained envelope on disk. Order:
 *   hash = SHA-256(prevHash ?? GENESIS_BODY | ts | JSON.stringify(payload))
 *   prevHash = the previous row's hash (null on the genesis row).
 */
export interface LedgerRow {
  readonly hash: string;
  readonly prevHash: string | null;
  readonly ts: string;
  readonly payload: LedgerEntry;
}

export interface PolicyContext {
  readonly tenantId: string;
  readonly amount: USDCents;
  readonly rail: string;
  readonly counterpartyRisk?: "low" | "medium" | "high";
  readonly businessOnly?: boolean;
  readonly bankruptcyFlag?: boolean;
  readonly disputeFlag?: boolean;
  readonly mcAuthorityVerified?: boolean;
  /**
   * Rolling-window spend (cents) on THIS rail over the dispatch horizon, as
   * observed by `ledger.read()` at the moment of dispatch. Populated by
   * helper policies (`velocityCheck`) and by demos that want to gate
   * individual actions against an aggregate (e.g. SMS-spam prevention).
   * Optional because not every project needs it.
   */
  readonly recentSpendForRail?: USDCents;
  /**
   * Milliseconds lookback for `recentSpendForRail`. Defaults to 7 days.
   * Projects may override for shorter wires (e.g. 1 h for SMS throttle).
   */
  readonly velocityWindowMs?: number;
}

/** Carrier bid shape used by Waybill's pure-TypeScript bid pre-scoring. */
export interface CarrierBid {
  readonly mc: string;
  readonly name: string;
  readonly rate_per_mile: number;
  readonly safety: number;
  readonly ontime: number;
  readonly equipment: string;
}

export interface ScoredCarrierBid extends CarrierBid {
  readonly rate_norm: number;
  readonly safety_norm: number;
  readonly ontime_norm: number;
  readonly equipment_norm: number;
  /** composite_score = rate_norm*0.40 + safety_norm*0.30 + ontime_norm*0.20 + equipment_norm*0.10 */
  readonly composite: number;
}

/** Compose a PolicyContext with safe defaults so callers can pass partials. */
export function composeCtx(
  base: Omit<PolicyContext, "counterpartyRisk"> &
    Partial<Pick<PolicyContext, "counterpartyRisk" | "businessOnly" | "bankruptcyFlag" | "disputeFlag" | "mcAuthorityVerified" | "recentSpendForRail" | "velocityWindowMs">>,
): PolicyContext {
  return {
    tenantId: base.tenantId,
    amount: base.amount,
    rail: base.rail,
    counterpartyRisk: base.counterpartyRisk ?? "low",
    businessOnly: base.businessOnly ?? false,
    bankruptcyFlag: base.bankruptcyFlag ?? false,
    disputeFlag: base.disputeFlag ?? false,
    mcAuthorityVerified: base.mcAuthorityVerified ?? false,
    recentSpendForRail: base.recentSpendForRail ?? (0 as USDCents),
    velocityWindowMs: base.velocityWindowMs ?? 7 * 24 * 3_600_000,
  };
}
