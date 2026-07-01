/**
 * FMCSA / SAFER adapter.
 *
 * In mock mode, returns deterministic results keyed on MC number.
 * In live mode (not yet implemented — no FMCSA API key available),
 * would hit SAFER's public API at https://safer.fmcsa.dot.gov/.
 *
 * This replaces the pattern of hand-passing `mcAuthorityVerified: true`
 * with a real function call so the NemoClaw structural gate is
 * non-bypassable even in demo mode.
 */

export interface FmcsaResult {
  mcNumber: string;
  verified: boolean;
  legalName: string;
  dbaName: string;
  safetyRating: "satisfactory" | "conditional" | "unsatisfactory" | "unknown";
  allowedToOperate: boolean;
}

/**
 * Known-good MC numbers for demo purposes:
 *   MC-784512 → Northwind Logistics (verified, satisfactory)
 *   MC-442111 → AllStateHaul (verified, satisfactory)
 *   MC-998201 → TempTruckers LLC (verified, conditional — high risk)
 *  anything else → unverified
 */
const MOCK_DB: Record<string, Omit<FmcsaResult, "mcNumber">> = {
  "MC-784512": {
    verified: true,
    legalName: "Northwind Logistics Inc.",
    dbaName: "Northwind Logistics",
    safetyRating: "satisfactory",
    allowedToOperate: true,
  },
  "MC-442111": {
    verified: true,
    legalName: "AllState Hauling LLC",
    dbaName: "AllStateHaul",
    safetyRating: "satisfactory",
    allowedToOperate: true,
  },
  "MC-998201": {
    verified: true,
    legalName: "TempTruckers Transportation LLC",
    dbaName: "TempTruckers LLC",
    safetyRating: "conditional",
    allowedToOperate: true,
  },
};

export async function verifyFmcsa(mcNumber: string): Promise<FmcsaResult> {
  const key = mcNumber.toUpperCase().trim();
  const entry = MOCK_DB[key];
  if (entry) {
    return { mcNumber: key, ...entry };
  }
  return {
    mcNumber: key,
    verified: false,
    legalName: "Unknown",
    dbaName: "Unknown",
    safetyRating: "unknown",
    allowedToOperate: false,
  };
}
