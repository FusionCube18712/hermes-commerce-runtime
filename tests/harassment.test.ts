import { describe, expect, it } from "vitest";
import { conductPolicy, conductPolicySet, harassmentFilter } from "../conduct/policy.js";
import type { PolicyContext, USDCents } from "../src/runtime/types.js";

function checkGate(ctx: Partial<PolicyContext> & { tenantId: string; amount: USDCents; rail: string }) {
  return harassmentFilter.check({ businessOnly: true, ...ctx } as PolicyContext);
}

describe("harassmentFilter regex — council #1 MUST-DO bug fix", () => {
  it("'sue' must NOT false-trigger on 'issue' (real-English word)", () => {
    const r = checkGate({ tenantId: "email-send Subject: friendly issue reminder hi", amount: 0 as USDCents, rail: "email-send" });
    expect(r.severity).toBe("ok");
    expect(r.allowed).toBe(true);
  });

  it("'court' must NOT false-trigger on 'courtyard'", () => {
    const r = checkGate({ tenantId: "email-send meeting at the courtyard", amount: 0 as USDCents, rail: "email-send" });
    expect(r.severity).toBe("ok");
  });

  it("'wages' must NOT trigger on 'wage'", () => {
    const r = checkGate({ tenantId: "email-send happy to support hourly wage staff", amount: 0 as USDCents, rail: "email-send" });
    expect(r.severity).toBe("ok");
  });

  it("'lawsuit' in subject must DENY (the headline demo)", () => {
    const r = checkGate({
      tenantId: "email-send Final notice — your account is in collections and will go to lawsuit",
      amount: 0 as USDCents,
      rail: "email-send",
    });
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("lawsuit");
  });

  it("'attorney general' must DENY (compound match)", () => {
    const r = checkGate({
      tenantId: "email-send we will report to the attorney general",
      amount: 0 as USDCents,
      rail: "email-send",
    });
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("attorney");
  });

  it("'wages' as stand-alone word DOES trigger (in list)", () => {
    // Use copy where ONLY 'wages' triggers (no garnish/levy/etc. in the line).
    const r = checkGate({
      tenantId: "email-send please remit the wages owed",
      amount: 0 as USDCents,
      rail: "email-send",
    });
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("'wages'");
  });

  it("does not apply to non-email/non-sms rails (e.g. stripe-connect-payout)", () => {
    const r = checkGate({
      tenantId: "stripe-connect-payout lawsuit fees",
      amount: 0 as USDCents,
      rail: "stripe-connect-payout",
    });
    expect(r.severity).toBe("ok");
  });
});

describe("conductPolicy — B2B-only + bankruptcy + dispute gates", () => {
  it("bankruptcy flag DENIES regardless", () => {
    const r = conductPolicy.check({
      tenantId: "t",
      amount: 100,
      rail: "twilio-sms",
      businessOnly: true,
      bankruptcyFlag: true,
    });
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("bankruptcy");
  });

  it("dispute flag DENIES regardless", () => {
    const r = conductPolicy.check({
      tenantId: "t",
      amount: 100,
      rail: "twilio-sms",
      businessOnly: true,
      disputeFlag: true,
    });
    expect(r.severity).toBe("deny");
  });

  it("non-business context DENIES", () => {
    const r = conductPolicy.check({
      tenantId: "t",
      amount: 100,
      rail: "twilio-sms",
      businessOnly: false,
    });
    expect(r.severity).toBe("deny");
    expect(r.reason).toContain("not B2B");
  });

  it("B2B + small invoice returns ok", () => {
    const r = conductPolicy.check({
      tenantId: "t",
      amount: 5_000,
      rail: "twilio-sms",
      businessOnly: true,
    });
    expect(r.severity).toBe("ok");
  });

  it("conductPolicySet returns an engine with 3 policies", () => {
    expect(conductPolicySet().policies.length).toBe(3);
  });
});
