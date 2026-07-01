import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Ledger } from "../src/runtime/ledger.js";
import { createNemotron } from "../src/runtime/nemotron.js";
import { createStripeKit } from "../src/runtime/stripe-kit.js";
import { buildRuntime, type Runtime } from "../src/runtime/loop.js";
import type { LedgerEntry, USDCents } from "../src/runtime/types.js";

let dir = "";
let rt: Runtime;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "runtime-helpers-"));
  const path = join(dir, "x.ndjson");
  rt = buildRuntime({
    nemotron: createNemotron(),
    stripe: createStripeKit(),
    ledger: new Ledger(path),
  });
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("stripeFeeSpendRow", () => {
  it("computes fee as 2.9% + 30¢ rounded", () => {
    const row = rt.stripeFeeSpendRow({
      id: "f1",
      memo: "fee on $100",
      amountCents: 10_000,
      occurredAt: "2026-06-29T00:00:00.000Z",
    });
    // 10000 * 0.029 = 290 ; + 30 = 320 cents = $3.20
    expect(row.amount).toBe(320);
    expect(row.rail).toBe("raw-stripe-fee");
    expect(row.id).toBe("f1");
    expect(row.destination).toBe("stripe-fee");
  });

  it("handles $0 amount gracefully (no crash)", () => {
    const row = rt.stripeFeeSpendRow({
      id: "f2",
      memo: "zero",
      amountCents: 0,
      occurredAt: "2026-06-29T00:00:00.000Z",
    });
    expect(row.amount).toBe(30); // floor: just the 30¢ fixed
  });
});

describe("recentSpendForRail", () => {
  it("returns 0 when ledger is empty", () => {
    expect(rt.recentSpendForRail("twilio-sms")).toBe(0);
  });

  it("sums only matching rail over the trailing window", () => {
    const writes: LedgerEntry[] = [
      { kind: "spend", entry: { id: "s1", destination: "twilio", rail: "twilio-sms", amount: 80, occurredAt: "2026-06-29T00:00:00.000Z", memo: "a" } },
      { kind: "spend", entry: { id: "s2", destination: "twilio", rail: "twilio-sms", amount: 120, occurredAt: "2026-06-29T00:00:01.000Z", memo: "b" } },
      { kind: "spend", entry: { id: "s3", destination: "postmark", rail: "postmark-domain", amount: 5, occurredAt: "2026-06-29T00:00:02.000Z", memo: "c" } },
      { kind: "earn", entry: { id: "e1", source: "stripe-checkout", amount: 247_300, occurredAt: "2026-06-29T00:00:03.000Z", memo: "d" } },
    ];
    for (const w of writes) rt.ledger.append(w);
    expect(rt.recentSpendForRail("twilio-sms")).toBe(200); // 80+120
    expect(rt.recentSpendForRail("postmark-domain")).toBe(5);
    expect(rt.recentSpendForRail("raw-stripe-fee")).toBe(0);
  });
});

describe("compileDailyDigest — extended includeKinds", () => {
  it("default behavior unchanged: deny-only", () => {
    rt.ledger.append({ kind: "provision", entry: { id: "p", resource: "stripe-connect-subaccount", tenantId: "t", occurredAt: "2026-06-29T00:00:00.000Z" } });
    expect(rt.compileDailyDigest().length).toBe(0);
  });

  it("includeKinds=['provision'] surfaces provisions as founder-decision", () => {
    rt.ledger.append({ kind: "provision", entry: { id: "p", resource: "stripe-connect-subaccount", tenantId: "acme", occurredAt: "2026-06-29T00:00:00.000Z" } });
    const d = rt.compileDailyDigest({ includeKinds: new Set(["provision"]) });
    expect(d.length).toBe(1);
    expect(d[0]!.rule).toBe("founder-decision");
    expect(d[0]!.attemptedAction).toBe("provision");
    expect(d[0]!.reason).toContain("stripe-connect-subaccount");
  });

  it("include multiple kinds: policy-deny + provision", () => {
    rt.ledger.append({
      kind: "policy-deny",
      primaryRule: "r1",
      attemptedAction: "social",
      reason: "default-deny",
      reasons: ["r1: default-deny"],
      rules: [{ rule: "r1", reason: "default-deny" }],
    });
    rt.ledger.append({ kind: "provision", entry: { id: "p", resource: "stripe-connect-subaccount", tenantId: "acme", occurredAt: "2026-06-29T00:00:01.000Z" } });
    const d = rt.compileDailyDigest({ includeKinds: new Set(["policy-deny", "provision"]) });
    expect(d.length).toBe(2);
    expect(d.map((x) => x.rule)).toContain("r1");
    expect(d.map((x) => x.rule)).toContain("founder-decision");
  });
});

// Keep Suppress any "import not used" warnings
type _Unused = USDCents;
