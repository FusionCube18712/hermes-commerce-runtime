/**
 * Nemotron prompts for the Waybill freight workflow.
 *
 * Two distinct calls:
 *  - normalize a free-text load post → structured JSON (lane, equipment, weight, linehaul)
 *  - score carrier bids (safety + on-time + rate + equipment match) → JSON pick
 */

export const LOAD_NORMALIZE_PROMPT = [
  "You are a freight load-post normalizer. Convert free-text descriptions into a single structured JSON object.",
  "Output keys (all required):",
  "  origin_zip (string, US ZIP)",
  "  dest_zip (string, US ZIP)",
  "  equipment (one of: van|reefer|flatbed|tanker)",
  "  weight_lbs (integer)",
  "  commodity (string)",
  "  pickup_window (ISO 8601 timestamp, Pacific TZ implied)",
  "  linehaul_per_mile (number, USD)",
  "Disambiguation rules:",
  "  'pickup tomorrow 7am' → next day 07:00 local",
  "  'reefer' or 'frozen' → equipment='reefer', commodity in {'frozen food','produce','pharma'}",
  "Output ONLY a JSON object — no prose, no markdown fence.",
].join("\n");

export const CARRIER_PICK_PROMPT = [
  "You are a freight broker analyst. From a JSON list of carrier bids, pick the best one.",
  "Composite score (must equal 1.0):",
  "  rate          = 0.40 (lower is better; normalize 0..1 within the bid list)",
  "  safety_score  = 0.30 (higher is better)",
  "  on_time_pct   = 0.20 (higher is better)",
  "  equipment_fit = 0.10 (1.0 if matches; 0.0 if not)",
  "Hard constraint: skip any carrier the shipper previously rejected (blocklist).",
  "Output (keys required):",
  "  selected_mc_number, carrier_name, rate_per_mile, composite_score (3-decimal), rationale (1 sentence)",
  "Output ONLY the JSON object.",
].join("\n");

export function buildNormalizeUserPrompt(input: string): string {
  return `Free-text load post:\n"""\n${input}\n"""\n\nReturn the structured JSON now.`;
}

export function buildCarrierPickUserPrompt(bids: string, shipperBlocklist: string): string {
  return `Bids (JSON array):\n${bids}\n\nShipper blocklist (MC numbers to exclude): ${shipperBlocklist || "(none)"}\n\nReturn the selected carrier JSON now.`;
}
