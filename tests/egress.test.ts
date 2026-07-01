import { describe, expect, it, afterEach } from "vitest";
import {
  assertEgressAllowed,
  EgressDenied,
  guardedFetch,
  isHostAllowed,
} from "../src/runtime/nemo-shell.js";

describe("NemoClaw egress allow-list (OpenShell containment)", () => {
  afterEach(() => {
    delete process.env["NEMOCLAW_EXTRA_EGRESS"];
  });

  it("permits the three sponsor hosts", () => {
    expect(isHostAllowed("integrate.api.nvidia.com")).toBe(true);
    expect(isHostAllowed("inference-api.nousresearch.com")).toBe(true);
    expect(isHostAllowed("api.stripe.com")).toBe(true);
  });

  it("denies an exfiltration host structurally", () => {
    expect(isHostAllowed("evil.example.com")).toBe(false);
    expect(() => assertEgressAllowed("https://evil.example.com/steal")).toThrow(EgressDenied);
  });

  it("guardedFetch refuses a non-approved host BEFORE any network call", async () => {
    // If the gate failed open this would attempt a real fetch; instead it must reject.
    await expect(guardedFetch("https://evil.example.com/x")).rejects.toBeInstanceOf(EgressDenied);
  });

  it("returns the resolved host for an approved URL", () => {
    expect(assertEgressAllowed("https://api.stripe.com/v1/charges")).toBe("api.stripe.com");
  });

  it("an unparseable URL is denied, not allowed", () => {
    expect(() => assertEgressAllowed("not a url")).toThrow(EgressDenied);
  });

  it("honors NEMOCLAW_EXTRA_EGRESS for opt-in hosts", () => {
    expect(isHostAllowed("extra.internal")).toBe(false);
    process.env["NEMOCLAW_EXTRA_EGRESS"] = "extra.internal, other.host";
    expect(isHostAllowed("extra.internal")).toBe(true);
    expect(isHostAllowed("other.host")).toBe(true);
  });
});
