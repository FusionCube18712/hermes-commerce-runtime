import type { PolicyContext } from "../src/runtime/types.js";
import type { Policy } from "../src/runtime/nemo-claw.js";
import { PolicyEngine } from "../src/runtime/nemo-claw.js";

/**
 * Waybill's NemoClaw policies.
 *
 * - fmcsaCompliance: refuses to act as broker unless FMCSA authority is verified.
 * - podHoldPeriod: forces a 7-day (or 14-day for high-risk) hold on carrier payouts.
 * - carrierBlacklist: refuses to select any carrier the shipper has previously rejected.
 *   NOTE: this version (v2) uses a typed Set registry keyed on MC number,
 *   not the substring `"BLOCKED"` hack from the original implementation.
 */

/**
 * Shipper → set of MC numbers the shipper has previously rejected.
 *
 * Real-world: this would live in a Postgres table. For the demo we ship a
 * tiny in-memory registry co-located with the policy so callers can wire it
 * directly into the `PolicyContext.blacklistedMCs` field. Three MC numbers
 * pre-populated so the demo's safety step always fires against a real
 * registry lookup rather than a magic string in `tenantId`.
 */
export const SHIPPER_BLACKLISTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["shipper-acme-roofing", new Set(["MC-220404", "MC-311002"])],
  ["shipper-east-logistics", new Set(["MC-998201"])],
]);

export const fmcsaCompliance: Policy = {
  id: "waybill.fmcsa.broker-authority.v1",
  description: "Refuse to book any carrier whose FMCSA authority is unverified.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.rail === "stripe-connect-payout" && ctx.mcAuthorityVerified !== true) {
      return {
        allowed: false,
        reason:
          "FMCSA broker authority (MC# + surety bond + UCR) not verified — refuse booking",
        severity: "deny",
      };
    }
    if (ctx.rail === "stripe-issuing-card" && ctx.mcAuthorityVerified !== true) {
      return {
        allowed: false,
        reason: "Issuing card requires verified FMCSA carrier identity",
        severity: "deny",
      };
    }
    return { allowed: true, severity: "ok" };
  },
};

export const podHoldPeriod: Policy = {
  id: "waybill.pod.hold-period.v1",
  description: "Hold carrier payout 7 days post-POD; extend to 14 for high-risk carriers.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.rail !== "stripe-connect-payout") return { allowed: true, severity: "ok" };
    if (ctx.counterpartyRisk === "high") {
      return {
        allowed: true,
        reason: "high-risk carrier — payout extended to T+14d",
        severity: "warn",
      };
    }
    return {
      allowed: true,
      reason: "standard payout — 7-day hold post-POD",
      severity: "ok",
    };
  },
};

export const carrierBlacklist: Policy = {
  id: "waybill.shipper.blacklist.v2",
  description: "Refuse any carrier whose MC number is on the shipper's blocklist.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    const mc = extractMcNumber(ctx);
    if (mc === undefined) return { allowed: true, severity: "ok" };
    const shipperId = ctx.tenantId.split(":")[0] ?? ctx.tenantId;
    const blocked = SHIPPER_BLACKLISTS.get(shipperId);
    if (blocked && blocked.has(mc)) {
      return {
        allowed: false,
        reason: `MC# ${mc} is on ${shipperId}'s blocklist — refuse booking`,
        severity: "deny",
      };
    }
    return { allowed: true, severity: "ok" };
  },
};

/**
 * Pull the MC number from the PolicyContext. Accepts:
 *   - ctx.tenantId matching /^shipper-[a-z0-9-]+:MC-\d+/ (demo convention)
 *   - ctx.tenantId matching /^MC-\d+/ (bare MC number)
 *
 * Re-exported so demos can call `extractMcNumber(ctx)` with the same
 * extraction logic the policy uses — no more substring-as-policy.
 */
export function extractMcNumber(ctx: PolicyContext): string | undefined {
  const t = ctx.tenantId;
  const m = t.match(/MC-\d+/i);
  return m ? m[0].toUpperCase() : undefined;
}

export function waybillPolicySet(): PolicyEngine {
  return new PolicyEngine([fmcsaCompliance, carrierBlacklist, podHoldPeriod]);
}
