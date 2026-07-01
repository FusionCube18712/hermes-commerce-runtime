/**
 * Pure-TypeScript carrier bid scoring for Waybill.
 *
 * Runs as the deterministic gate BEFORE the Nemotron carrier-pick call.
 * Composite = rate_norm*0.40 + safety_norm*0.30 + ontime_norm*0.20 +
 * equipment_norm*0.10. rate normalized 0..1 within the bid list (lower
 * rate ⇒ higher score).
 *
 * Returns sorted descending by (composite, mc lex) — the deterministic
 * tie-breaker ensures run-to-run reproducibility (thinker verdict: use
 * strict UTF-16 `<` / `>`, not `localeCompare`).
 */

import type { CarrierBid, ScoredCarrierBid } from "../src/runtime/types.js";

/**
 * Scoring options. `safetyFloor` excludes any carrier below the floor BEFORE
 * scoring — matches real freight-broker behavior (a reefer load never gets a
 * FMCSA-conditional or "unsatisfactory" carrier, regardless of how cheap).
 */
export interface ScoringOptions {
  readonly safetyFloor?: number;
}

/** Sorts lexicographically by composite then by lowercase mc. */
export function sortScoredBids(scored: readonly ScoredCarrierBid[]): ScoredCarrierBid[] {
  return scored.slice().sort((a, b) => {
    if (a.composite !== b.composite) return b.composite - a.composite;
    const am = a.mc.toLowerCase();
    const bm = b.mc.toLowerCase();
    // Deterministic tie-breaker: stable strict UTF-16 comparison.
    if (am < bm) return -1;
    if (am > bm) return 1;
    return 0;
  });
}

/** Picked carrier after safety-filter + sort. */
export function pickCarrier(
  bids: readonly CarrierBid[],
  opts: ScoringOptions = {},
): ScoredCarrierBid {
  const scored = scoreCarrierBids(bids, opts);
  const sorted = sortScoredBids(scored);
  return sorted[0]!;
}

/**
 * Composite-scoring — applies the published weights to each normalised
 * component: rate_norm*0.40 + safety_norm*0.30 + ontime_norm*0.20 + equipment_norm*0.10.
 * Composite ≤ 1.0 (bounded). Round to 3 decimals so on-stage print matches
 * the prompt's "composite_score (3-decimal)" format.
 *
 * When `opts.safetyFloor` is supplied, any bid with safety < floor is
 * excluded BEFORE scoring — matches industry practice. A carrier
 * below the floor never enters the composite, even if it's cheapest.
 */
export function scoreCarrierBids(
  bids: readonly CarrierBid[],
  opts: ScoringOptions = {},
): ScoredCarrierBid[] {
  const requestedEquipment = "reefer";
  const floor = opts.safetyFloor ?? 0;
  const qualified = floor > 0 ? bids.filter((b) => b.safety >= floor) : bids.slice();
  if (qualified.length === 0) return [];
  const rates = qualified.map((b) => b.rate_per_mile);
  const minRate = Math.min(...rates);
  const maxRate = Math.max(...rates);
  const rateSpan = maxRate - minRate;
  return qualified.map<ScoredCarrierBid>((bid) => {
    const rate_norm =
      rateSpan === 0 ? 1 : Number(((maxRate - bid.rate_per_mile) / rateSpan).toFixed(3));
    const safety_norm = Number((bid.safety / 100).toFixed(3));
    const ontime_norm = Number((bid.ontime / 100).toFixed(3));
    const equipment_norm = bid.equipment === requestedEquipment ? 1 : 0;
    const composite = Number(
      (rate_norm * 0.4 + safety_norm * 0.3 + ontime_norm * 0.2 + equipment_norm * 0.1).toFixed(3),
    );
    return {
      ...bid,
      rate_norm,
      safety_norm,
      ontime_norm,
      equipment_norm,
      composite,
    };
  });
}
