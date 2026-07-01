/**
 * Stripe Projects provisioner — the real "provision its own SaaS" rail.
 *
 * The Hermes hackathon's provisioning capability is delivered by the Stripe
 * Projects CLI plugin: an agent runs `stripe projects add <provider>/<service>`,
 * Stripe provisions the service in the user's own provider account, generates
 * credentials, and syncs them into the project `.env`. This is distinct from
 * raw Stripe Connect/Issuing (money movement) — it's how an agent stands up
 * Twilio / Resend / Neon / Vercel for itself.
 *
 * Modes:
 *  - LIVE: shells out to the real `stripe projects` CLI. Gated behind BOTH
 *    HERMES_USE_LIVE=1 AND STRIPE_PROJECTS_LIVE=1 (because it provisions real,
 *    billable resources) AND the `stripe` binary actually being present.
 *  - MOCK: deterministic provisioning that returns the same env-key shape the
 *    CLI would sync, so demos run with zero setup.
 *
 * Refs:
 *  - Stripe Projects CLI: https://docs.stripe.com/projects  ·  https://projects.dev
 *  - Hermes skill: .../docs/user-guide/skills/optional/payments/payments-stripe-projects
 */

import { execFileSync } from "node:child_process";

export interface ProvisionedService {
  /** "twilio/sms", "resend/email", "neon/postgres", ... */
  readonly resource: string;
  /** Env var names the CLI synced into .env (values stay in the vault). */
  readonly envKeys: readonly string[];
  /** Raw CLI stdout (live) or a mock note. */
  readonly raw: string;
  readonly mode: "live" | "mock";
}

export interface StripeProjects {
  readonly mode: "live" | "mock";
  /** `stripe projects init` — prepare the encrypted vault for this project. */
  init(projectName: string): Promise<{ ok: boolean; raw: string }>;
  /** `stripe projects add <provider>/<service>` — provision + sync creds. */
  provision(provider: string, service: string): Promise<ProvisionedService>;
  /** `stripe projects list` — what is wired to this project. */
  status(): Promise<string>;
}

/** The env keys each provider/service syncs — used by the mock and asserted by tests. */
const ENV_KEYS: Record<string, readonly string[]> = {
  "twilio/sms": ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_PHONE_NUMBER"],
  "twilio/voice": ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"],
  "resend/email": ["RESEND_API_KEY", "RESEND_FROM_DOMAIN"],
  "postmark/email": ["POSTMARK_SERVER_TOKEN", "POSTMARK_FROM_DOMAIN"],
  "neon/postgres": ["DATABASE_URL"],
  "vercel/hosting": ["VERCEL_TOKEN", "VERCEL_PROJECT_ID"],
};

function keysFor(resource: string): readonly string[] {
  return ENV_KEYS[resource] ?? [`${resource.replace(/[^A-Z0-9]+/gi, "_").toUpperCase()}_API_KEY`];
}

function stripeCliPresent(): boolean {
  try {
    execFileSync("stripe", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function createStripeProjects(): StripeProjects {
  const useLive = process.env["HERMES_USE_LIVE"] === "1" && process.env["STRIPE_PROJECTS_LIVE"] === "1";
  if (useLive && stripeCliPresent()) return liveProjects();
  return mockProjects();
}

function runCli(args: string[]): string {
  return execFileSync("stripe", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function liveProjects(): StripeProjects {
  const fallback = mockProjects();
  return {
    mode: "live",
    async init(projectName) {
      try {
        const raw = runCli(["projects", "init", projectName]);
        return { ok: true, raw: raw.trim() };
      } catch (err) {
        return { ok: false, raw: `stripe projects init failed: ${String(err).slice(0, 160)}` };
      }
    },
    async provision(provider, service) {
      const resource = `${provider}/${service}`;
      try {
        const raw = runCli(["projects", "add", resource]);
        // The CLI prints the synced .env keys; capture any we recognize plus
        // anything matching KEY=... lines it emitted.
        const emitted = Array.from(raw.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)).map((m) => m[1] as string);
        const envKeys = emitted.length > 0 ? emitted : keysFor(resource);
        return { resource, envKeys, raw: raw.trim(), mode: "live" };
      } catch (err) {
        const fb = await fallback.provision(provider, service);
        return { ...fb, raw: `live add failed (${String(err).slice(0, 120)}); mock: ${fb.raw}` };
      }
    },
    async status() {
      try {
        return runCli(["projects", "list"]).trim();
      } catch (err) {
        return `stripe projects list failed: ${String(err).slice(0, 160)}`;
      }
    },
  };
}

function mockProjects(): StripeProjects {
  const provisioned: string[] = [];
  return {
    mode: "mock",
    async init(projectName) {
      return { ok: true, raw: `mock: initialized vault .projects/vault/vault.json for '${projectName}'` };
    },
    async provision(provider, service) {
      const resource = `${provider}/${service}`;
      provisioned.push(resource);
      const envKeys = keysFor(resource);
      return {
        resource,
        envKeys,
        raw: `mock: provisioned ${resource}; synced ${envKeys.length} key(s) to .env`,
        mode: "mock",
      };
    },
    async status() {
      return provisioned.length > 0
        ? provisioned.map((r) => `  ${r}  →  ${keysFor(r).join(", ")}`).join("\n")
        : "  (no services provisioned yet)";
    },
  };
}
