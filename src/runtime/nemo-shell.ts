/**
 * NemoClaw / OpenShell egress sandbox.
 *
 * The real NVIDIA NemoClaw stack runs each agent inside an OpenShell
 * sandbox behind an *egress allow-list*: the agent can reach only approved
 * hosts, and provider keys never leave the backend. We can't ship the
 * OpenShell runtime in a TypeScript demo, but we CAN make the same
 * guarantee structural in-process: every outbound HTTP call the agent
 * makes (Nemotron, Hermes, content-safety) routes through `guardedFetch`,
 * which refuses any host not on the allow-list BEFORE a byte leaves the box.
 *
 * This is what turns "contained, behind an egress allow-list" from prose
 * (README) into an enforced, testable invariant — the NemoClaw pillar.
 *
 * Ref: NVIDIA NemoClaw overview — OpenShell sandbox + egress controls.
 *      https://docs.nvidia.com/nemoclaw/latest/about/overview
 */

/** Hosts the agent is permitted to reach. Everything else is denied. */
export const EGRESS_ALLOWLIST: readonly string[] = [
  "integrate.api.nvidia.com", // Nemotron 3 Ultra + content-safety NIMs
  "inference-api.nousresearch.com", // Nous Portal (Hermes) inference
  "api.stripe.com", // Stripe REST (used by the official SDK)
];

/** Thrown when the sandbox blocks a call to a non-approved host. */
export class EgressDenied extends Error {
  readonly host: string;
  constructor(host: string) {
    super(
      `NemoClaw egress denied: '${host}' is not on the OpenShell allow-list ` +
        `(${EGRESS_ALLOWLIST.join(", ")})`,
    );
    this.name = "EgressDenied";
    this.host = host;
  }
}

/** Extra hosts approved for this process via env (comma-separated). */
function extraAllowed(): readonly string[] {
  const raw = process.env["NEMOCLAW_EXTRA_EGRESS"];
  if (!raw) return [];
  return raw
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
}

/** True iff `host` is on the static allow-list or the env extension. */
export function isHostAllowed(host: string): boolean {
  const h = host.toLowerCase();
  return EGRESS_ALLOWLIST.includes(h) || extraAllowed().includes(h);
}

/**
 * Resolve a URL's host, throwing `EgressDenied` if it is not approved.
 * Exported so non-fetch transports (e.g. the official Stripe SDK, whose
 * base host `api.stripe.com` is on the list) can assert the same gate.
 */
export function assertEgressAllowed(url: string): string {
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    throw new EgressDenied(`(unparseable url: ${url.slice(0, 60)})`);
  }
  if (!isHostAllowed(host)) throw new EgressDenied(host);
  return host;
}

/**
 * Drop-in `fetch` that enforces the NemoClaw egress allow-list. Every live
 * agent client calls this instead of global `fetch`, so a prompt-injected
 * "exfiltrate to evil.com" attempt fails at the sandbox boundary, not at a
 * downstream policy check.
 */
export async function guardedFetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  assertEgressAllowed(url);
  return fetch(url, init);
}
