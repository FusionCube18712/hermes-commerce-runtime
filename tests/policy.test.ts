import { describe, expect, it } from "vitest";
import { PolicyEngine, type Policy } from "../src/runtime/nemo-claw.js";
import type { PolicyContext } from "../src/runtime/types.js";

const allow: Policy = {
  id: "test.allow",
  description: "always-allow",
  check(): { allowed: true; severity: "ok" } {
    return { allowed: true, severity: "ok" };
  },
};

const warn: Policy = {
  id: "test.warn-amount-over-50",
  description: "warn on amount > $50",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "warn" | "ok" } {
    if (ctx.amount > 5_000) return { allowed: true, reason: `amount $${ctx.amount} over $50`, severity: "warn" };
    return { allowed: true, severity: "ok" };
  },
};

const denyA: Policy = {
  id: "test.deny-a",
  description: "deny if not businessOnly",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "deny" } {
    if (ctx.businessOnly === false) return { allowed: false, reason: "consumer-context", severity: "deny" };
    return { allowed: true, severity: "ok" };
  },
};

const denyB: Policy = {
  id: "test.deny-b",
  description: "deny if amount > $5000",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "deny" } {
    if (ctx.amount > 5_000) return { allowed: false, reason: `amount $${ctx.amount} > $5000`, severity: "deny" };
    return { allowed: true, severity: "ok" };
  },
};

describe("PolicyEngine", () => {
  it("returns ok when all policies allow", () => {
    const eng = new PolicyEngine([allow, allow]);
    const ctx: PolicyContext = { tenantId: "t", amount: 100, rail: "x" };
    expect(eng.evaluate(ctx).severity).toBe("ok");
    expect(eng.evaluateAll(ctx).severity).toBe("ok");
  });

  it("legacy evaluate() returns first-deny-wins", () => {
    const eng = new PolicyEngine([denyA, denyB]);
    const ctx: PolicyContext = {
      tenantId: "t",
      amount: 10_000,
      rail: "x",
      businessOnly: false,
    };
    const r = eng.evaluate(ctx);
    expect(r.severity).toBe("deny");
    expect(r.primaryRule).toBeUndefined();
    // Legacy: returns single reason, not aggregated
    expect(r.reason).toBe("consumer-context");
  });

  it("evaluateAll() aggregates EVERY deny reason (Linus verdict)", () => {
    const eng = new PolicyEngine([denyA, denyB]);
    const ctx: PolicyContext = {
      tenantId: "t",
      amount: 10_000,
      rail: "x",
      businessOnly: false,
    };
    const r = eng.evaluateAll(ctx);
    expect(r.severity).toBe("deny");
    expect(r.allowed).toBe(false);
    expect(r.allReasons).toHaveLength(2);
    expect(r.primaryRule).toBe("test.deny-a");
    expect(r.denials?.map((d) => d.rule)).toEqual(["test.deny-a", "test.deny-b"]);
    expect(r.allReasons?.[0]).toContain("test.deny-a");
    expect(r.allReasons?.[1]).toContain("test.deny-b");
  });

  it("warn does not block but is preserved", () => {
    const eng = new PolicyEngine([warn]);
    const ctx: PolicyContext = { tenantId: "t", amount: 6_000, rail: "x" };
    const r = eng.evaluate(ctx);
    expect(r.severity).toBe("warn");
    expect(r.allowed).toBe(true);
  });

  it("evaluateAll() treats warn as ok in the all-clear path", () => {
    const eng = new PolicyEngine([warn, allow, allow]);
    const ctx: PolicyContext = { tenantId: "t", amount: 6_000, rail: "x" };
    const r = eng.evaluateAll(ctx);
    expect(r.severity).toBe("warn");
    expect(r.allowed).toBe(true);
  });

  it("empty engine evaluates to ok", () => {
    const eng = new PolicyEngine([]);
    const ctx: PolicyContext = { tenantId: "t", amount: 100, rail: "x" };
    expect(eng.evaluate(ctx).severity).toBe("ok");
    expect(eng.evaluateAll(ctx).severity).toBe("ok");
  });
});
