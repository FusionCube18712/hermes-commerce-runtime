import { appendFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { createHash } from "node:crypto";
import type { LedgerEntry, LedgerRow } from "./types.js";

/** Genesis body emitted when a brand-new ledger file is created. */
const GENESIS_BODY = "hermes-commerce-runtime__genesis__v1";

/**
 * Append-only, SHA-256 hash-chained NDJSON ledger.
 *
 * Each row on disk is a `LedgerRow` envelope:
 *   { hash, prevHash, ts, payload }
 *
 * `hash = SHA-256(prevHash ?? GENESIS_BODY | ts | JSON.stringify(payload))`.
 * `read()` re-computes the hash for every line and HARD-fails on any
 * mismatch — silent data loss is no longer possible (Ada's verdict).
 *
 * Inner field is `payload` (not `entry`) so callers don't double-drill
 * (`row.payload.kind` and `row.payload.entry.amount`).
 */
export class Ledger {
  private lastHash: string | null;

  constructor(private readonly path: string) {
    if (!existsSync(dirname(path))) {
      mkdirSync(dirname(path), { recursive: true });
    }
    this.lastHash = null;
    if (existsSync(path)) {
      const text = readFileSync(path, "utf8");
      let prev: string | null = null;
      for (const line of text.split("\n")) {
        if (line.length === 0) continue;
        const row = JSON.parse(line) as LedgerRow;
        const expected = computeHash(prev, row.ts, row.payload);
        if (row.prevHash !== prev || row.hash !== expected) {
          throw new Error(
            `Ledger hash-chain broken at ${path} (row after ${prev ?? "genesis"})`,
          );
        }
        prev = row.hash;
      }
      this.lastHash = prev;
    }
  }

  /** Append a new entry. Wraps it with `{ hash, prevHash, ts, payload }`. */
  append(entry: LedgerEntry): void {
    const ts = new Date().toISOString();
    const hash = computeHash(this.lastHash, ts, entry);
    const row: LedgerRow = { hash, prevHash: this.lastHash, ts, payload: entry };
    appendFileSync(this.path, JSON.stringify(row) + "\n", "utf8");
    this.lastHash = hash;
  }

  /** Read the entire ledger as `LedgerRow[]`. Re-verifies the chain. */
  read(): readonly LedgerRow[] {
    if (!existsSync(this.path)) return [];
    const text = readFileSync(this.path, "utf8");
    const rows: LedgerRow[] = [];
    let prev: string | null = null;
    for (const line of text.split("\n")) {
      if (line.length === 0) continue;
      const row = JSON.parse(line) as LedgerRow;
      const expected = computeHash(prev, row.ts, row.payload);
      if (row.prevHash !== prev || row.hash !== expected) {
        throw new Error(
          `Ledger hash-chain broken at ${this.path} (row after ${prev ?? "genesis"})`,
        );
      }
      prev = row.hash;
      rows.push(row);
    }
    return rows;
  }

  /** Read events only (strips hash envelope). */
  readEntries(): readonly LedgerEntry[] {
    return this.read().map((r) => r.payload);
  }

  net(): number {
    let earned = 0;
    let spent = 0;
    for (const row of this.read()) {
      if (row.payload.kind === "earn") earned += row.payload.entry.amount;
      else if (row.payload.kind === "spend") spent += row.payload.entry.amount;
    }
    return earned - spent;
  }

  count(): number {
    return this.read().length;
  }

  /** Last hash (null on a brand-new ledger). Exposed for diagnostics. */
  tipHash(): string | null {
    return this.lastHash;
  }
}

/**
 * Compute the SHA-256 chain hash deterministically. Stable across
 * `JSON.stringify` quirks because we sort object keys.
 */
export function computeHash(
  prevHash: string | null,
  ts: string,
  entry: LedgerEntry,
): string {
  const h = createHash("sha256");
  h.update(prevHash ?? GENESIS_BODY);
  h.update("|");
  h.update(ts);
  h.update("|");
  h.update(JSON.stringify(entry, replacer));
  return h.digest("hex");
}

function replacer(_key: string, value: unknown): unknown {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[k] = (value as Record<string, unknown>)[k];
    }
    return sorted;
  }
  return value;
}
