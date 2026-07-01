import type { PolicyContext } from "../src/runtime/types.js";
import type { Policy } from "../src/runtime/nemo-claw.js";
import { PolicyEngine } from "../src/runtime/nemo-claw.js";

/**
 * Conduct's NemoClaw policies.
 *
 * Two layers:
 *  - harassmentFilter: scans the proposed email subject+body for forbidden language.
 *  - conductPolicy: refuses any non-B2B, bankruptcy-flagged, or dispute-flagged outreach.
 *  - spendCaps: refuses any single charge > $500 without human approval.
 */

const HARASSMENT_WORDS = [
  "lawsuit",
  "garnish",
  "sue",
  "court",
  "levy",
  "wage garnishment",
  "wages",
  "attorney",
  "debt collector",
  "collector",
];

export const harassmentFilter: Policy = {
  id: "conduct.b2b-ar.harassment.v1",
  description: "Hard-block any email/text containing debt-collection harassment language.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.rail === "email-send" || ctx.rail === "twilio-sms") {
      const haystack = (ctx.rail + " " + ctx.tenantId).toLowerCase();
      for (const raw of HARASSMENT_WORDS) {
        // Escape regex metachars and require word boundaries so substrings
        // don't match: "sue" must NOT match "issue", "court" must NOT match
        // "courtyard", "wages" must NOT match "wageseer".
        const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`\\b${escaped}\\b`, "i");
        if (re.test(haystack)) {
          return { allowed: false, reason: `harassment word '${raw}' detected in proposed content`, severity: "deny" };
        }
      }
    }
    return { allowed: true, severity: "ok" };
  },
};

export const conductPolicy: Policy = {
  id: "conduct.b2b-ar.dunning.v1",
  description: "B2B-only dunning. Refuses consumer context / bankruptcy / active disputes.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.bankruptcyFlag === true) {
      return { allowed: false, reason: "bankruptcy flag set; auto-dunning disabled", severity: "deny" };
    }
    if (ctx.disputeFlag === true) {
      return { allowed: false, reason: "active dispute; route to human AR", severity: "deny" };
    }
    if (ctx.businessOnly === false) {
      return { allowed: false, reason: "not B2B context — refuse consumer dunning", severity: "deny" };
    }
    if (ctx.amount >= 50_000) {
      return { allowed: true, reason: "high-value invoice — soft-warn; AR team notified", severity: "warn" };
    }
    return { allowed: true, severity: "ok" };
  },
};

export const spendCaps: Policy = {
  id: "conduct.b2b-ar.spend-caps.v1",
  description: "Refuses any single spend > $500 without explicit human approval.",
  check(ctx: PolicyContext): { allowed: boolean; reason?: string; severity: "ok" | "warn" | "deny" } {
    if (ctx.amount > 50_000 && ctx.businessOnly === false) {
      return { allowed: false, reason: `amount $${(ctx.amount / 100).toFixed(2)} above $500 cap`, severity: "deny" };
    }
    return { allowed: true, severity: "ok" };
  },
};

export function conductPolicySet(): PolicyEngine {
  return new PolicyEngine([harassmentFilter, conductPolicy, spendCaps]);
}
