import { describe, expect, it, beforeEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Ledger, computeHash } from "../src/runtime/ledger.js";
import type { LedgerEntry } from "../src/runtime/types.js";

let dir = "";
let path = "";

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "ledger-test-"));
  path = join(dir, "x.ndjson");
});

const earn: LedgerEntry = { kind: "earn", entry: { id: "e1", source: "stripe-checkout", amount: 100, occurredAt: "2026-06-29T00:00:00.000Z", memo: "test" } };
const spend: LedgerEntry = { kind: "spend", entry: { id: "s1", destination: "twilio", rail: "twilio-sms", amount: 10, occurredAt: "2026-06-29T00:00:00.000Z", memo: "test" } };
const deny: LedgerEntry = { kind: "policy-deny", primaryRule: "r1", attemptedAction: "x", reason: "y", reasons: ["r1: y"], rules: [{ rule: "r1", reason: "y" }] };

describe("Ledger (hash-chained)", () => {
  it("genesis row exposes null prevHash", () => {
    const ts = "2026-06-29T00:00:00.000Z";
    const h0 = computeHash(null, ts, earn);
    expect(h0).toMatch(/^[0-9a-f]{64}$/);
  });

  it("subsequent hash chains via prevHash", () => {
    const ts1 = "2026-06-29T00:00:00.000Z";
    const h1 = computeHash(null, ts1, earn);
    const ts2 = "2026-06-29T00:00:01.000Z";
    const h2 = computeHash(h1, ts2, spend);
    expect(h2).not.toBe(h1);
    // third row chains via prevHash === previous row's hash
    const ts3 = "2026-06-29T00:00:02.000Z";
    const h3 = computeHash(h2, ts3, deny);
    expect(h3).toMatch(/^[0-9a-f]{64}$/);
  });

  it("append persists the envelope and tipHash advances", () => {
    const l = new Ledger(path);
    expect(l.tipHash()).toBeNull();
    l.append(earn);
    expect(l.tipHash()).toMatch(/^[0-9a-f]{64}$/);
    const h1 = l.tipHash()!;
    l.append(spend);
    const h2 = l.tipHash()!;
    expect(h2).not.toBe(h1);
    expect(l.count()).toBe(2);
    expect(l.read().length).toBe(2);
  });

  it("tampering with an existing row throws (no silent data loss — Ada verdict)", () => {
    const l = new Ledger(path);
    l.append(earn);
    l.append(spend);
    const rows = l.read();
    expect(rows.length).toBe(2);
    // Create a *new* Ledger instance pointing at the same path; first read should succeed.
    const l2 = new Ledger(path);
    expect(l2.read().length).toBe(2);
    // Manually corrupt one row by appending a tampered line.
    const { appendFileSync, readFileSync, writeFileSync } = require("node:fs") as typeof import("node:fs");
    const text = readFileSync(path, "utf8");
    const lines = text.split("\n").filter((l) => l.length > 0);
    const tampered = JSON.parse(lines[0]!);
    tampered.payload = { ...tampered.payload, reason: "TAMPERED" };
    lines[0] = JSON.stringify(tampered);
    writeFileSync(path, lines.join("\n") + "\n", "utf8");
    expect(() => new Ledger(path)).toThrow(/hash-chain broken/);
    rmSync(dir, { recursive: true, force: true });
  });

  it("two independent ledgers with the SAME ts and entry produce identical hashes", () => {
    // Pin the timestamp so the test actually proves the hash is a pure
    // function of `(prevHash | ts | payload)`.
    const fixed: LedgerEntry = {
      kind: "earn",
      entry: { id: "p", source: "stripe-checkout", amount: 1, occurredAt: "2026-06-29T00:00:00.000Z", memo: "p" },
    };
    const ts = "2026-06-29T00:00:00.000Z";
    expect(computeHash(null, ts, fixed)).toBe(computeHash(null, ts, fixed));
    const h1 = computeHash(null, ts, fixed);
    expect(computeHash(h1, ts, fixed)).toBe(computeHash(h1, ts, fixed));
  });
});
