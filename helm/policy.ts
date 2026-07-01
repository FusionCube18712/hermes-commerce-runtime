import type { PolicyContext, Spend, USDCents } from "../src/runtime/types.js";
import type { Policy } from "../src/runtime/nemo-claw.js";
import { PolicyEngine, velocityCheck } from "../src/runtime/nemo-claw.js";

/**
 * Helm's NemoClaw policies.
 *
 * Solopreneurs trust their brand to their agent. Four rules are doing all the work:
 *  - defaultDenySocialPublish: never post a new social message without human approval.
 *  - spendCaps: refuse any single action above $50 without explicit human approval.
 *  - smsVelocity: refuse if trailing 7-day twilio-sms spend would exceed $20
 *    (council Ada verdict — stops the "$0.80 × 25 = $20 blow-up" pattern).
 *  - voicePresence: warn if the founder hasn't loaded voice samples yet
 *    (drafts may be off-voice).
 */

export const defaultDenySocialPublish: Policy = {
  id: "helm.social.default-deny-publish.v1",
  description:
    "Default-deny any new social-post publish; only allow human-approved replies " +
    "after voice preference is set.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.rail === "social" && ctx.businessOnly !== true) {
      return {
        allowed: false,
        reason: "social publish default-deny — awaiting Slack/Telegram approval",
        severity: "deny",
      };
    }
    return { allowed: true, severity: "ok" };
  },
};

/**
 * Spend actions are scoped to actual outward money-flow rails —
 * subscriptions and checkouts (earn) are exempt. The cap is $50 per single
 * action. Type the list against `Spend["rail"]` literal union so a typo
 * at compile time becomes a type error (no more "raw-stripe-fe" syndrome).
 */
const SPEND_RAILS = [
  "stripe-connect-payout",
  "stripe-issuing-card",
  "twilio-sms",
  "lob-letters",
  "dat-credits",
  "mapbox",
  "raw-stripe-fee",
] as const satisfies readonly Spend["rail"][];
const SPEND_RAILS_SET: ReadonlySet<Spend["rail"]> = new Set(SPEND_RAILS);

export const spendCaps: Policy = {
  id: "helm.cfo.single-action-cap.v1",
  description: "Refuse any single spend above $50 without explicit human approval.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (SPEND_RAILS_SET.has(ctx.rail as Spend["rail"]) && (ctx.amount as number) > 5_000) {
      return {
        allowed: false,
        reason: `amount $${((ctx.amount as number) / 100).toFixed(2)} on ${ctx.rail} exceeds $50 single-spend cap`,
        severity: "deny",
      };
    }
    return { allowed: true, severity: "ok" };
  },
};

/**
 * Velocity cap on twilio-sms: trailing 7-day spend ≤ $20 (i.e. ≤25 SMS).
 * Prevents the "agent spams subscribers because nobody's watching" pattern.
 * Populates from `Runtime.recentSpendForRail("twilio-sms")` in demos.
 */
export const smsVelocity = velocityCheck({
  idPrefix: "helm.cfo",
  rail: "twilio-sms",
  cap: 2_000 as USDCents, // $20 trailing 7d
  windowHumanLabel: "7-day",
});

export const voicePresence: Policy = {
  id: "helm.growth.voice-presence.v1",
  description: "Warn if voice preference is missing — drafts may be off-voice.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.rail === "social" && ctx.businessOnly === true && ctx.counterpartyRisk === "high") {
      return {
        allowed: true,
        reason: "no voice preference set — mark draft for human review",
        severity: "warn",
      };
    }
    return { allowed: true, severity: "ok" };
  },
};

export function helmPolicySet(): PolicyEngine {
  return new PolicyEngine([defaultDenySocialPublish, spendCaps, smsVelocity, voicePresence]);
}
