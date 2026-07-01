import { describe, expect, it } from "vitest";
import {
  carrierBlacklist,
  extractMcNumber,
  SHIPPER_BLACKLISTS,
} from "../waybill/policy.js";
import type { PolicyContext, USDCents } from "../src/runtime/types.js";

const baseCtx = (overrides: Partial<PolicyContext>): PolicyContext => ({
  tenantId: "shipper-acme-roofing",
  amount: 0 as USDCents,
  rail: "stripe-connect-payout",
  ...overrides,
});

describe("Waybill carrierBlacklist — typed Set registry (v2)", () => {
  it("denies when ctx.mcNumber is in the shipper's blocklist", () => {
    const ctx = baseCtx({ tenantId: "shipper-acme-roofing:MC-220404" });
    const m = extractMcNumber(ctx);
    expect(m).toBe("MC-220404");
    const r = carrierBlacklist.check(ctx);
    expect(r.severity).toBe("deny");
    expect(r.reason).toMatch(/MC-220404.*blocklist/i);
  });

  it("allows when ctx.mcNumber is NOT in the blocklist", () => {
    const ctx = baseCtx({ tenantId: "shipper-acme-roofing:MC-784512" });
    const r = carrierBlacklist.check(ctx);
    expect(r.allowed).toBe(true);
  });

  it("allows when there is no MC number to extract (e.g. twilio-sms rail)", () => {
    const ctx = baseCtx({ tenantId: "shipper-acme-roofing", rail: "twilio-sms" });
    const r = carrierBlacklist.check(ctx);
    expect(r.allowed).toBe(true);
  });

  it("registry is shipper-scoped — different shipper with same MC ≠ block", () => {
    const ctx = baseCtx({ tenantId: "shipper-another-co:MC-220404" });
    const r = carrierBlacklist.check(ctx);
    expect(r.allowed).toBe(true);
  });

  it("case-insensitive MC match", () => {
    const ctx = baseCtx({ tenantId: "shipper-acme-roofing:mc-220404" });
    const r = carrierBlacklist.check(ctx);
    expect(r.severity).toBe("deny");
  });

  it("registry contains pre-populated shippers", () => {
    expect(SHIPPER_BLACKLISTS.get("shipper-acme-roofing")?.has("MC-220404")).toBe(true);
    expect(SHIPPER_BLACKLISTS.get("shipper-acme-roofing")?.size).toBeGreaterThan(0);
  });
});
