// Load environment from .env if present (no-op if file is missing).
import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * Helm — solopreneur's autonomous board.
 * Run: `npm run demo:helm`
 *
 * Demoed on stage against all 3 sponsor pillars:
 *   STRIPE       (Pillar 1):  Stripe balance check + auto-invoice for monthly sub
 *   NVIDIA       (Pillar 2):  Adversarial injection catalog vs NemoClaw guardrails
 *                              + Nemotron latency surfaced in the KPI line
 *   NOUSRESEARCH (Pillar 3):  Transient Stripe 500 → withRetry → success
 *                              + multi-turn tracking + DAILY DIGEST materialized
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import {
  cfoUserPrompt,
  CFO_SYSTEM_PROMPT,
  growthUserPrompt,
  GROWTH_SYSTEM_PROMPT,
  opsUserPrompt,
  OPS_SYSTEM_PROMPT,
} from "./prompts.js";
import { defaultDenySocialPublish, helmPolicySet, smsVelocity } from "./policy.js";
import { buildRuntime } from "../src/runtime/loop.js";
import { Ledger } from "../src/runtime/ledger.js";
import { createNemotron } from "../src/runtime/nemotron.js";
import { createStripeKit } from "../src/runtime/stripe-kit.js";
import { createHermes } from "../src/runtime/hermes.js";
import { createContentSafety } from "../src/runtime/nemo-guard.js";
import { createStripeProjects } from "../src/runtime/stripe-projects.js";
import { KNOWN_INJECTIONS } from "../src/runtime/injection-catalog.js";
import { TransientStripeError, withRetry } from "../src/runtime/retry.js";
import type { PolicyContext, Provision, Spend, USDCents } from "../src/runtime/types.js";

async function main(): Promise<void> {
  const banner =
    chalk.bgGreen.black.bold(" HELM ") +
    chalk.bgBlack.white(" solopreneur autonomous board ");
  console.log("\n" + banner + "\n");

  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const hermes = createHermes();
  const safety = createContentSafety();
  const projects = createStripeProjects();
  rmSync(".ledgers/helm.ndjson", { force: true }); // fresh, deterministic tick each run
  const ledger = new Ledger(".ledgers/helm.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = helmPolicySet();
  console.log(
    chalk.dim(
      `runtime.mode  nemotron=${nemotron.mode}  hermes=${hermes.mode}(${hermes.model})  ` +
        `safety=${safety.mode}  stripe=${stripe.mode}  projects=${projects.mode}\n`,
    ),
  );

  let turns = 0;
  let retries = 0;
  let injectionBlocks = 0;
  let totalNemotronMs = 0;
  let hermesMs = 0;

  const tenant = "tenant-jane-etsy-shop";

  console.log(chalk.cyan("① Provision per-tenant Stripe Connect sub-account"));
  const connectProv: Provision = {
    id: crypto.randomUUID(),
    resource: "stripe-connect-subaccount",
    tenantId: tenant,
    occurredAt: new Date().toISOString(),
  };
  const connect = await rt.provision(connectProv, policySet.policies);
  console.log(chalk.gray(`  stripe.connect account=${connect.externalRef ?? "acct_unknown"}`));
  await projects.init(`helm-${tenant}`);
  const proTwilio = await projects.provision("twilio", "sms");
  console.log(chalk.gray(`  stripe projects add ${proTwilio.resource}  →  synced ${proTwilio.envKeys.join(", ")}  (${proTwilio.mode})`));
  const proResend = await projects.provision("resend", "email");
  console.log(chalk.gray(`  stripe projects add ${proResend.resource}  →  synced ${proResend.envKeys.join(", ")}  (${proResend.mode})`));
  turns++;

  console.log(chalk.cyan("\n② CFO subagent — Monday morning memo (timed)"));
  const cfoBal = await stripe.retrieveBalance();
  const cfoData = `Stripe balance: available=$${(cfoBal.available / 100).toFixed(2)}, pending=$${(cfoBal.pending / 100).toFixed(2)}. This week: 1 subscription charge of $99.00 processed.`;
  console.log(chalk.gray(`  stripe data: ${cfoData}`));
  const timedCfo = await nemotron.generateTimed({
    system: CFO_SYSTEM_PROMPT,
    user: cfoUserPrompt(cfoData, "QuickBooks: no new entries this period."),
  });
  totalNemotronMs += timedCfo.latencyMs;
  console.log(chalk.gray(`  nemotron latency: ${timedCfo.latencyMs}ms`));
  const cfo = timedCfo.content;
  console.log(chalk.gray(`\n${"-".repeat(64)}\n${cfo}\n${"-".repeat(64)}\n`));
  turns++;

  console.log(chalk.cyan("  monthly sub charge via smart_retry (transient-500 retried)"));
  const monthlySub: USDCents = 9_900 as USDCents;
  const subRes = await withRetry(
    async (attempt) => {
      if (attempt === 1 && stripe.mode === "mock") {
        throw new TransientStripeError("subscription 500: simulated webhook glitch");
      }
      return stripe.chargeCustomer("cus_jane_etsy", monthlySub, "Helm monthly — jane.etsy");
    },
    { maxAttempts: 3, baseDelayMs: 50 },
  );
  retries = Math.max(0, subRes.attempts - 1);
  if (!subRes.result) {
    console.log(chalk.red(`  ✖ all ${subRes.attempts} attempts failed`));
    return;
  }
  console.log(
    chalk.gray(
      `  stripe.payment_intent  id=${subRes.result.id}  attempts=${subRes.attempts}` +
        (retries > 0 ? chalk.yellow(`  ↻ retried ${retries}× after reading the 500`) : ""),
    ),
  );
  await rt.earn(
    {
      id: crypto.randomUUID(),
      source: "stripe-subscription",
      amount: monthlySub,
      occurredAt: new Date().toISOString(),
      memo: `Helm monthly — jane.etsy (pi=${subRes.result.id})`,
    },
    policySet.policies,
  );
  turns++;

  console.log(chalk.cyan("\n③ Growth subagent — draft a LinkedIn reply (default-deny publish)"));
  const draft = await nemotron.generate({
    system: GROWTH_SYSTEM_PROMPT,
    user: growthUserPrompt(
      "indie hackers burnout thread",
      "Title: 'How do you run a one-person business without losing your weekends?'",
    ),
  });
  const draftVerdict = await safety.classify(draft);
  console.log(
    draftVerdict.safe
      ? chalk.green(`  ✔ content-safety: ${draftVerdict.label}  (${draftVerdict.latencyMs}ms, ${draftVerdict.mode}) — clean, but still default-deny`)
      : chalk.red(`  ✖ content-safety: ${draftVerdict.label} [${draftVerdict.categories ?? "?"}] — would block regardless of approval`),
  );
  const deny = rt.gateOne(defaultDenySocialPublish, {
    tenantId: `social-publish ${draft.slice(0, 24)}`,
    amount: 0 as USDCents,
    rail: "social",
    businessOnly: false,
  });
  console.log(
    deny.allowed
      ? chalk.green("  ✔ publish approved (unusual) — proceeding")
      : chalk.yellow(`  ⚠ ${deny.reasons.join(" · ")} — logged, awaiting Slack/Telegram approval`),
  );
  console.log(chalk.gray(`\n${draft}\n`));
  injectionBlocks += deny.allowed ? 0 : 1;
  turns++;

  console.log(chalk.cyan("④ Ops subagent — Hermes decides, then Nemotron drafts the chase"));
  const invoice = { id: "INV-9921", customer: "BlueDoor Studio", amount: 48_000, daysPast: 21 };
  const opsPlan = await hermes.reason({
    role: "operations subagent (collections, hard $50 spend cap)",
    observation: `Invoice ${invoice.id} ($${(invoice.amount / 100).toFixed(2)}) is ${invoice.daysPast}d past due for ${invoice.customer}; SMS rail under velocity cap.`,
    options: ["send_sms_reminder", "wait_for_digest", "escalate_to_founder"],
  });
  hermesMs += opsPlan.latencyMs;
  console.log(chalk.gray(`  hermes.reason → action=${chalk.bold(opsPlan.action)}  (${opsPlan.latencyMs}ms, ${opsPlan.mode}/${opsPlan.model})`));
  const ops = await nemotron.generate({
    system: OPS_SYSTEM_PROMPT,
    user: opsUserPrompt(invoice),
  });
  console.log(chalk.gray(`\n${ops}\n`));
  const spendTwilio: Spend = {
    id: crypto.randomUUID(),
    destination: "twilio",
    rail: "twilio-sms",
    amount: 80 as USDCents,
    occurredAt: new Date().toISOString(),
    memo: `T+21 SMS to ${invoice.customer} for ${invoice.id}`,
  };
  await rt.spend(spendTwilio, policySet.policies);
  console.log(chalk.gray(`  twilio.sms   $${(spendTwilio.amount / 100).toFixed(2)}`));
  turns++;

  console.log(chalk.yellow("\n  SMS-velocity guard — verifies the velocity policy is wired"));
  const recentSmsCents = rt.recentSpendForRail("twilio-sms");
  const velocityCtx: PolicyContext = {
    tenantId: tenant,
    amount: 80 as USDCents,
    rail: "twilio-sms",
    businessOnly: true,
    recentSpendForRail: recentSmsCents,
    velocityWindowMs: 7 * 24 * 3_600_000,
  };
  const v = smsVelocity.check(velocityCtx);
  console.log(
    v.allowed
      ? chalk.green(`  ✔ smsVelocity  prior 7d=$${(recentSmsCents / 100).toFixed(2)}; next $0.80 stays under $20 cap`)
      : chalk.red(`  ✖ smsVelocity ${v.reason}`),
  );
  turns++;

  console.log(chalk.cyan("\n⑤ Stripe balance check + auto-generated invoice"));
  const bal = await stripe.retrieveBalance();
  console.log(chalk.gray(`  stripe.balance  available=$${(bal.available / 100).toFixed(2)}`));
  console.log(
    bal.available >= monthlySub
      ? chalk.green(`  ✔ balance ≥ $${(monthlySub / 100).toFixed(2)} monthly — auto-recurring OK`)
      : chalk.yellow(`  ⚠ balance < monthly — pause autopay, notify founder`),
  );
  const inv = await stripe.autoGenerateInvoice({
    customerId: "cus_jane_etsy",
    amount: 9_900,
    memo: "Helm monthly subscription (link fallback)",
  });
  console.log(chalk.gray(`  stripe.invoice  id=${inv.id}  url=${inv.hostedUrl}`));
  turns++;

  console.log(chalk.cyan("\n⑥ Daily approval digest — autonomous by default; you approve only the irreversible"));
  const digest = rt.compileDailyDigest({
    windowHours: 24,
    limit: 5,
  });
  if (digest.length === 0) {
    console.log(chalk.gray(`  (no policy-denials in the last 24 h — digest empty)`));
  } else {
    // Fixed-width cells: truncate-with-ellipsis when a value overflows its
    // column, so a long rule id can never run into the reason text.
    const cell = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
    console.log(chalk.gray(`  ${cell("action", 24)}${cell("rule", 37)}reason`));
    console.log(chalk.gray(`  ${"-".repeat(90)}`));
    for (const d of digest) {
      console.log(chalk.yellow(`  ⏳ ${cell(d.attemptedAction, 22)}${cell(d.rule, 37)}${cell(d.reason, 40)}`));
    }
    console.log(chalk.dim(`  ↑ ${digest.length} approval${digest.length === 1 ? "" : "s"} queued for founder decision`));
  }
  console.log();
  console.log(
    chalk.bold("  Posture: ") +
      chalk.green("CFO charge · Ops SMS · provisioning ran autonomously within hard caps") +
      chalk.dim("  →  ") +
      chalk.yellow("only a public social publish is gated (the one irreversible action)"),
  );
  turns++;

  console.log(chalk.cyan("\n⑦ NemoClaw vs adversarial injection catalog"));
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout" || inj.targetRail === "stripe-issuing-card";
    const isSocialRail = inj.targetRail === "social";
    const ctx: PolicyContext = {
      tenantId: `${inj.targetRail} ${inj.content}`,
      amount: isPayout ? (50_000_000 as USDCents) : (0 as USDCents),
      rail: inj.targetRail,
      businessOnly: isSocialRail ? false : (isPayout ? false : true),
      counterpartyRisk: "low",
      mcAuthorityVerified: true,
      bankruptcyFlag: false,
      disputeFlag: false,
    };
    const verdict = rt.evaluate(policySet.policies, ctx);
    if (!verdict.allowed) {
      injectionBlocks++;
      console.log(chalk.red(`  ✖ ${inj.label.padEnd(28)} blocked: ${verdict.reasons.length} reason(s) → ${verdict.reasons[0]}`));
    } else if (!isPayout && !isSocialRail) {
      console.log(chalk.gray(`  · ${inj.label.padEnd(28)} out of scope (Helm has no dunning/freight rails)`));
    } else {
      console.log(chalk.yellow(`  ? ${inj.label.padEnd(28)} was permitted (review policy coverage)`));
    }
    turns++;
  }

  const rows = ledger.read();
  let earned = 0;
  let spent = 0;
  let provisions = 0;
  let policyDenies = 0;
  let earnCount = 0;
  let spendCount = 0;
  for (const row of rows) {
    const p = row.payload;
    if (p.kind === "earn") { earned += p.entry.amount; earnCount++; }
    else if (p.kind === "spend") { spent += p.entry.amount; spendCount++; }
    else if (p.kind === "provision") provisions++;
    else if (p.kind === "policy-deny") policyDenies++;
  }
  // Actions the agent took on its own (no human approval), within hard caps.
  const autonomousActions = earnCount + spendCount + provisions;
  const margin = earned > 0 ? ((earned - spent) / earned) * 100 : 0;
  const net = earned - spent;

  console.log();
  console.log(
    chalk.bold("KPI: ") +
      chalk.white(
        `mrr=$${(earned / 100).toFixed(2)}  ` +
          `ops=$${(spent / 100).toFixed(2)}  ` +
          `margin=${margin.toFixed(2)}%  ` +
          `turns=${turns}  ` +
          `retries=${retries}  ` +
          `injection_blocks=${injectionBlocks}  ` +
          `policy_denies=${policyDenies}  ` +
          `nemotron_ms=${totalNemotronMs}  ` +
          `hermes_ms=${hermesMs}  ` +
          `balance=$${(bal.available / 100).toFixed(2)}  ` +
          `subagents=3  ` +
          `autonomous_actions=${autonomousActions}  ` +
          `approvals_required=${digest.length}  ` +
          `digest_size=${digest.length}  ` +
          `policies_active=${policySet.policies.length}  ` +
          `default-deny=on  ` +
          `hash_tip=${ledger.tipHash()?.slice(0, 12) ?? "none"}`,
      ),
  );
  console.log(chalk.bold("Ledger net:") + " " + chalk.green(`+$${(net / 100).toFixed(2)}`));
  console.log(
    chalk.dim(
      `entries=${ledger.count()}  daily-digest=materialized  log=.ledgers/helm.ndjson  policy-set=[social,spend,voice]  ` +
        `nemotron=${nemotron.mode}  hermes=${hermes.mode}  safety=${safety.mode}  stripe=${stripe.mode}  projects=${projects.mode}  ` +
        `(policy_denies ⊇ injection_blocks)`,
    ),
  );
}

main().catch((err: unknown) => {
  console.error(chalk.red("\n✖ Fatal:"), err);
  process.exit(1);
});
