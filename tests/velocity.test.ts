import { describe, expect, it } from "vitest";
import { velocityCheck } from "../src/runtime/nemo-claw.js";
import type { PolicyContext, USDCents } from "../src/runtime/types.js";

const smsCap = velocityCheck({
  idPrefix: "test",
  rail: "twilio-sms",
  cap: 2_000 as USDCents,
  windowHumanLabel: "7-day",
});

describe("velocityCheck — council Ada verdict", () => {
  it("allows when prior+next ≤ cap", () => {
    const ctx: PolicyContext = {
      tenantId: "t",
      amount: 80 as USDCents,
      rail: "twilio-sms",
      recentSpendForRail: 1_000 as USDCents, // $10 prior
      velocityWindowMs: 7 * 24 * 3_600_000,
    };
    const r = smsCap.check(ctx);
    expect(r.allowed).toBe(true);
    expect(r.severity).toBe("ok");
  });

  it("denies when prior+next > cap ($20 trailing 7d)", () => {
    const ctx: PolicyContext = {
      tenantId: "t",
      amount: 80 as USDCents,
      rail: "twilio-sms",
      recentSpendForRail: 1_999 as USDCents, // $19.99 prior
      velocityWindowMs: 7 * 24 * 3_600_000,
    };
    const r = smsCap.check(ctx);
    expect(r.allowed).toBe(false);
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("twilio-sms");
    expect(r.reason).toMatch(/prior|next|exceed/i);
  });

  it("does not trigger on rails other than the configured one", () => {
    const ctx: PolicyContext = {
      tenantId: "t",
      amount: 99_999_99 as USDCents,
      rail: "raw-stripe-fee",
      recentSpendForRail: 99_999_99 as USDCents,
      velocityWindowMs: 7 * 24 * 3_600_000,
    };
    const r = smsCap.check(ctx);
    expect(r.allowed).toBe(true);
  });

  it("rule id includes rail slug", () => {
    expect(smsCap.id).toMatch(/twilio-sms/);
  });
});
