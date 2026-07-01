import { describe, expect, it } from "vitest";
import { createHermes } from "../src/runtime/hermes.js";
import { createStripeProjects } from "../src/runtime/stripe-projects.js";
import { buildSafetyPrompt, createContentSafety } from "../src/runtime/nemo-guard.js";

describe("Hermes (Nous Portal) client — mock mode", () => {
  it("picks the first option as the in-policy action and reports model + latency", async () => {
    const h = createHermes();
    expect(h.mode).toBe("mock"); // no NOUS_API_KEY + HERMES_USE_LIVE in CI
    expect(h.model).toBe("Hermes-4-405B");
    const plan = await h.reason({
      role: "AR agent",
      observation: "Invoice 30d past due, draft is safe.",
      options: ["charge_now", "escalate"],
    });
    expect(plan.action).toBe("charge_now");
    expect(plan.thought.length).toBeGreaterThan(0);
    expect(plan.latencyMs).toBeGreaterThan(0);
    expect(plan.mode).toBe("mock");
  });

  it("defaults to 'proceed' when no options are supplied", async () => {
    const plan = await createHermes().reason({ role: "agent", observation: "context" });
    expect(plan.action).toBe("proceed");
  });
});

describe("Stripe Projects provisioner — mock mode", () => {
  it("syncs the expected env keys per provider/service", async () => {
    const p = createStripeProjects();
    expect(p.mode).toBe("mock");
    const twilio = await p.provision("twilio", "sms");
    expect(twilio.resource).toBe("twilio/sms");
    expect(twilio.envKeys).toContain("TWILIO_ACCOUNT_SID");
    expect(twilio.envKeys).toContain("TWILIO_PHONE_NUMBER");

    const resend = await p.provision("resend", "email");
    expect(resend.envKeys).toContain("RESEND_API_KEY");

    const neon = await p.provision("neon", "postgres");
    expect(neon.envKeys).toEqual(["DATABASE_URL"]);
  });

  it("init prepares a vault and status lists provisioned services", async () => {
    const p = createStripeProjects();
    const init = await p.init("waybill-acme");
    expect(init.ok).toBe(true);
    await p.provision("twilio", "sms");
    const status = await p.status();
    expect(status).toContain("twilio/sms");
  });

  it("falls back to a generic key for unknown providers", async () => {
    const out = await createStripeProjects().provision("acme", "widget");
    expect(out.envKeys[0]).toBe("ACME_WIDGET_API_KEY");
  });
});

describe("content-safety prompt template + mock verdict", () => {
  it("buildSafetyPrompt wraps the text in the NIM's expected conversation markers", () => {
    const prompt = buildSafetyPrompt("please remit payment");
    expect(prompt).toContain("<BEGIN CONVERSATION>");
    expect(prompt).toContain("User: please remit payment");
    expect(prompt).toContain("<END CONVERSATION>");
    expect(prompt).toContain('"User Safety"');
    expect(prompt).toContain("S10: Harassment");
  });

  it("mock guard flags harassment language with categories", async () => {
    const g = createContentSafety();
    expect(g.mode).toBe("mock");
    const bad = await g.classify("we will garnish your wages");
    expect(bad.safe).toBe(false);
    expect(bad.label).toBe("unsafe");
    expect(bad.categories).toContain("Harassment");
  });

  it("mock guard passes clean copy", async () => {
    const ok = await createContentSafety().classify("Friendly reminder that your invoice is due.");
    expect(ok.safe).toBe(true);
    expect(ok.label).toBe("safe");
  });
});
