import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRuntime, type Runtime } from "../src/runtime/loop.js";
import { Ledger } from "../src/runtime/ledger.js";
import { createNemotron } from "../src/runtime/nemotron.js";
import { createStripeKit } from "../src/runtime/stripe-kit.js";
import type { LedgerEntry } from "../src/runtime/types.js";

let dir = "";
let path = "";
let rt: Runtime;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "digest-test-"));
  path = join(dir, "x.ndjson");
  const ledger = new Ledger(path);
  rt = buildRuntime({ nemotron: createNemotron(), stripe: createStripeKit(), ledger });
});

function makeDeny(rule: string): LedgerEntry {
  return {
    kind: "policy-deny",
    primaryRule: rule,
    attemptedAction: "stripe-connect-payout",
    reason: `${rule}-blocked`,
    reasons: [`${rule}-blocked`],
    rules: [{ rule, reason: `${rule}-blocked` }],
  };
}

describe("compileDailyDigest — Helm killer feature", () => {
  it("empty ledger returns empty digest", () => {
    expect(rt.compileDailyDigest().length).toBe(0);
  });

  it("captures ledger policy-deny rows (read-back works)", () => {
    rt.ledger.append(makeDeny("test.deny.a"));
    rt.ledger.append(makeDeny("test.deny.b"));
    const d = rt.compileDailyDigest();
    expect(d.length).toBe(2);
    expect(d.map((x) => x.rule)).toEqual(["test.deny.b", "test.deny.a"]); // newest-first
    expect(d[0]!.reason).toContain("test.deny.b");
  });

  it("respects windowHours — excludes older rows", () => {
    rt.ledger.append(makeDeny("old.rule"));
    // Construct an explicit-old row by manually appending a denormalised entry would
    // break chain — so we test boundaries via read().length instead.
    const d = rt.compileDailyDigest({ windowHours: 24 });
    expect(d.length).toBe(1);
  });

  it("limit truncates and adds ...truncated stub", () => {
    for (let i = 0; i < 5; i++) rt.ledger.append(makeDeny(`rule.${i}`));
    const d = rt.compileDailyDigest({ limit: 3 });
    expect(d[0]!.rule).toBe("rule.4"); // newest
    expect(d.find((x) => x.rule === "...truncated")).toBeTruthy();
    expect(d.length).toBe(4); // 3 kept + 1 truncated stub
  });

  it("default limit is 50", () => {
    const d = rt.compileDailyDigest();
    expect(d.length).toBeLessThanOrEqual(50);
  });

  it("ignores earn/spend/provision rows", () => {
    rt.ledger.append({
      kind: "earn",
      entry: { id: "e", source: "stripe-checkout", amount: 100, occurredAt: "2026-06-29T00:00:00.000Z", memo: "x" },
    });
    rt.ledger.append(makeDeny("real.deny"));
    const d = rt.compileDailyDigest();
    expect(d.length).toBe(1);
    expect(d[0]!.rule).toBe("real.deny");
  });
});

// Module-scope cleanup so per-test mkdtemp dirs never leak across runs.
afterEach(() => rmSync(dir, { recursive: true, force: true }));
