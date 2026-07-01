import { describe, expect, it } from "vitest";
import { verifyFmcsa } from "../src/runtime/fmcsa.js";

describe("FMCSA / SAFER adapter", () => {
  it("MC-784512 (Northwind) → verified, satisfactory, allowed to operate", async () => {
    const r = await verifyFmcsa("MC-784512");
    expect(r.mcNumber).toBe("MC-784512");
    expect(r.verified).toBe(true);
    expect(r.safetyRating).toBe("satisfactory");
    expect(r.allowedToOperate).toBe(true);
    expect(r.legalName).toMatch(/Northwind/i);
  });

  it("MC-442111 (AllStateHaul) → verified, satisfactory", async () => {
    const r = await verifyFmcsa("MC-442111");
    expect(r.verified).toBe(true);
    expect(r.safetyRating).toBe("satisfactory");
  });

  it("MC-998201 (TempTruckers) → verified but CONDITIONAL safety (high risk)", async () => {
    const r = await verifyFmcsa("MC-998201");
    expect(r.verified).toBe(true);
    expect(r.safetyRating).toBe("conditional");
    expect(r.allowedToOperate).toBe(true);
  });

  it("MC-000000 (unknown) → unverified, not allowed", async () => {
    const r = await verifyFmcsa("MC-000000");
    expect(r.verified).toBe(false);
    expect(r.safetyRating).toBe("unknown");
    expect(r.allowedToOperate).toBe(false);
  });

  it("lowercased mc_number accepts uppercased key lookup", async () => {
    const r = await verifyFmcsa("mc-784512");
    expect(r.mcNumber).toBe("MC-784512");
  });

  it("whitespace mc_number tolerated (trim)", async () => {
    const r = await verifyFmcsa("  MC-784512  ");
    expect(r.mcNumber).toBe("MC-784512");
    expect(r.verified).toBe(true);
  });
});
