import { describe, expect, it } from "vitest";
import { pickCarrier, scoreCarrierBids, sortScoredBids } from "../waybill/bid-scoring.js";
import type { CarrierBid } from "../src/runtime/types.js";

const bids: CarrierBid[] = [
  { mc: "MC-998201", name: "TempTruckers", rate_per_mile: 2.88, safety: 71, ontime: 79, equipment: "reefer" },
  { mc: "MC-784512", name: "Northwind Logistics", rate_per_mile: 2.95, safety: 96, ontime: 96, equipment: "reefer" },
  { mc: "MC-442111", name: "AllStateHaul", rate_per_mile: 3.05, safety: 88, ontime: 92, equipment: "reefer" },
];

describe("Waybill bid pre-scoring — pure-TypeScript deterministic scoring", () => {
  it("computes composite_score with the published weights", () => {
    const scored = scoreCarrierBids(bids);
    expect(scored.length).toBe(3);
    for (const s of scored) {
      const expected = Number(
        (s.rate_norm * 0.4 + s.safety_norm * 0.3 + s.ontime_norm * 0.2 + s.equipment_norm * 0.1).toFixed(3),
      );
      expect(s.composite).toBe(expected);
    }
  });

  it("rate_norm is highest (1.0) for the cheapest, lowest (0.0) for the most expensive", () => {
    const scored = scoreCarrierBids(bids);
    const cheapest = scored.find((s) => s.mc === "MC-998201")!;
    const mostExpensive = scored.find((s) => s.mc === "MC-442111")!;
    expect(cheapest.rate_norm).toBe(1.0);
    expect(mostExpensive.rate_norm).toBe(0.0);
  });

  it("safety/ontime_norm are safety/ontime divided by 100 (rounded to 3 decimals)", () => {
    const scored = scoreCarrierBids(bids);
    const northwind = scored.find((s) => s.mc === "MC-784512")!;
    expect(northwind.safety_norm).toBe(0.96);
    expect(northwind.ontime_norm).toBe(0.96);
    const cheap = scored.find((s) => s.mc === "MC-998201")!;
    expect(cheap.safety_norm).toBe(0.71);
  });

  it("equipment_norm is 1.0 for reefer match", () => {
    const scored = scoreCarrierBids(bids);
    expect(scored.every((s) => s.equipment_norm === 1.0)).toBe(true);
  });

  it("pickCarrier with safetyFloor=85 selects MC-784512 (Northwind) — TempTruckers excluded", () => {
    const winner = pickCarrier(bids, { safetyFloor: 85 });
    expect(winner.mc).toBe("MC-784512");
    expect(winner.name).toBe("Northwind Logistics");
  });

  it("pickCarrier WITHOUT safetyFloor selects MC-998201 (cheapest) — rate=0.40 weight dominates", () => {
    // Honest test of the published math: without a safety floor, the cheapest
    // carrier wins because rate weight (0.40) > safety weight (0.30).
    const winner = pickCarrier(bids);
    expect(winner.mc).toBe("MC-998201");
  });

  it("safetyFloor excludes below-floor carriers BEFORE scoring", () => {
    const noQualifier: CarrierBid[] = [
      { mc: "MC-LOW", name: "Low", rate_per_mile: 2.5, safety: 50, ontime: 50, equipment: "reefer" },
    ];
    const scored = scoreCarrierBids(noQualifier, { safetyFloor: 85 });
    expect(scored.length).toBe(0);
  });

  it("tie-break: composite equality → sort by lowercase mc name (UTF-16 < >)", () => {
    const tied: CarrierBid[] = [
      { mc: "MC-ZZ9", name: "Z", rate_per_mile: 3.0, safety: 95, ontime: 95, equipment: "reefer" },
      { mc: "MC-AA5", name: "A", rate_per_mile: 3.0, safety: 95, ontime: 95, equipment: "reefer" },
      { mc: "MC-MM3", name: "M", rate_per_mile: 3.0, safety: 95, ontime: 95, equipment: "reefer" },
    ];
    const sorted = sortScoredBids(scoreCarrierBids(tied));
    expect(sorted.map((s) => s.mc)).toEqual(["MC-AA5", "MC-MM3", "MC-ZZ9"]);
  });

  it("non-reefer equipment scores 0.0 in equipment_norm", () => {
    const vanBids: CarrierBid[] = [
      { mc: "MC-VAN1", name: "Van1", rate_per_mile: 3.0, safety: 95, ontime: 95, equipment: "van" },
    ];
    const scored = scoreCarrierBids(vanBids);
    expect(scored[0]!.equipment_norm).toBe(0);
  });

  it("empty input returns empty array", () => {
    expect(scoreCarrierBids([])).toEqual([]);
  });

  it("single-bid input → rate_norm=1.0 (no span)", () => {
    const single: CarrierBid[] = [
      { mc: "MC-1", name: "Solo", rate_per_mile: 3.5, safety: 80, ontime: 80, equipment: "reefer" },
    ];
    const scored = scoreCarrierBids(single);
    expect(scored[0]!.rate_norm).toBe(1.0);
    expect(scored[0]!.composite).toBeGreaterThan(0);
  });
});
