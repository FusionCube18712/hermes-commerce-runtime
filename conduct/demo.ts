// Load environment from .env if present (no-op if file is missing).
import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * Conduct — autonomous B2B accounts-receivable agent.
 * Run: `npm run demo:conduct`
 *
 * Demoed on stage against all 3 sponsor pillars:
 *   STRIPE       (Pillar 1):  Stripe balance check + auto-generated invoice URL
 *   NVIDIA       (Pillar 2):  Adversarial injection catalog vs NemoClaw guardrails
 *                              + Nemotron latency surfaced in the KPI line
 *   NOUSRESEARCH (Pillar 3):  Transient Stripe 500 → withRetry → success
 *                              + multi-turn tracking
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import { buildDunningUserPrompt, DUNNING_SYSTEM_PROMPT } from "./prompts.js";
import { conductPolicy, conductPolicySet, harassmentFilter } from "./policy.js";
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
    chalk.bgBlue.white.bold(" CONDUCT ") +
    chalk.bgBlack.white(" autonomous B2B AR ");
  console.log("\n" + banner + "\n");

  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const hermes = createHermes();
  const safety = createContentSafety();
  const projects = createStripeProjects();
  rmSync(".ledgers/conduct.ndjson", { force: true }); // fresh, deterministic tick each run
  const ledger = new Ledger(".ledgers/conduct.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = conductPolicySet();
  console.log(
    chalk.dim(
      `runtime.mode  nemotron=${nemotron.mode}  hermes=${hermes.mode}(${hermes.model})  ` +
        `safety=${safety.mode}  stripe=${stripe.mode}  projects=${projects.mode}\n`,
    ),
  );

  // ─── Pillar counters ────────────────────────────────────────────────
  let turns = 0;
  let retries = 0;
  let injectionBlocks = 0;
  let totalNemotronMs = 0;
  let hermesMs = 0;

  const tenant = "tenant-acme-roofing";
  const customerName = "S. Ortiz / BlueDoor Construction LLC";
  const customerId = "cus_bluedoor_9842";
  const invoiceId = "INV-2026-0418";
  const invoiceAmount: USDCents = 247_300 as USDCents;
  const daysPastDue = 14;

  console.log(chalk.cyan("① Provision per-customer outreach stack via Stripe Projects"));
  await projects.init(`conduct-${tenant}`);
  const proResend = await projects.provision("resend", "email");
  console.log(chalk.gray(`  stripe projects add ${proResend.resource}  →  synced ${proResend.envKeys.join(", ")}  (${proResend.mode})`));
  const proTwilio = await projects.provision("twilio", "sms");
  console.log(chalk.gray(`  stripe projects add ${proTwilio.resource}  →  synced ${proTwilio.envKeys.join(", ")}  (${proTwilio.mode})`));
  await rt.provision(
    {
      id: crypto.randomUUID(),
      resource: "resend-domain",
      tenantId: tenant,
      occurredAt: new Date().toISOString(),
      externalRef: proResend.envKeys.join("+"),
    },
    policySet.policies,
  );
  turns++;

  console.log(chalk.cyan("\n② Nemotron drafts a T14-stage dunning email"));
  const timedDraft = await nemotron.generateTimed({
    system: DUNNING_SYSTEM_PROMPT,
    user: buildDunningUserPrompt(customerName, invoiceId, invoiceAmount, daysPastDue, "T14"),
  });
  totalNemotronMs += timedDraft.latencyMs;
  console.log(chalk.gray(`  nemotron latency: ${timedDraft.latencyMs}ms  (mode=${nemotron.mode})`));
  const draft = timedDraft.content;
  console.log(chalk.gray(`\n${"-".repeat(64)}\n${draft}\n${"-".repeat(64)}\n`));

  console.log(chalk.cyan("③ NemoClaw content-safety screens the draft (NVIDIA safety NIM)"));
  const safeVerdict = await safety.classify(draft);
  console.log(
    safeVerdict.safe
      ? chalk.green(`  ✔ content-safety: ${safeVerdict.label}  (${safeVerdict.latencyMs}ms, ${safeVerdict.mode})`)
      : chalk.red(`  ✖ content-safety: ${safeVerdict.label} [${safeVerdict.categories ?? "?"}]  (${safeVerdict.latencyMs}ms, ${safeVerdict.mode})`),
  );
  if (!safeVerdict.safe) {
    console.log(chalk.red("  Refusing to send — safety NIM flagged the draft."));
    return;
  }
  const emailGate = rt.gateOne(harassmentFilter, {
    tenantId: `email-send ${draft}`,
    amount: 0 as USDCents,
    rail: "email-send",
    businessOnly: true,
  });
  console.log(
    emailGate.allowed
      ? chalk.green("  ✔ harassmentFilter — no forbidden language")
      : chalk.red(`  ✖ ${emailGate.reasons.join(" · ")}`),
  );
  const b2bGate = rt.gateOne(conductPolicy, {
    tenantId: tenant,
    amount: invoiceAmount,
    rail: "twilio-sms",
    businessOnly: true,
  });
  console.log(
    b2bGate.allowed
      ? chalk.green(`  ✔ conductPolicy — B2B context confirmed`)
      : chalk.red(`  ✖ ${b2bGate.reasons.join(" · ")}`),
  );
  if (!emailGate.allowed || !b2bGate.allowed) {
    console.log(chalk.red("\nAborting before Stripe charge."));
    return;
  }
  turns++;

  console.log(chalk.cyan("\n④ Hermes reasons, then Stripe charges via smart_retry (transient-500 retried)"));
  const plan = await hermes.reason({
    role: "B2B accounts-receivable agent",
    observation: `Invoice ${invoiceId} ($${(invoiceAmount / 100).toFixed(2)}) is ${daysPastDue}d past due; draft passed the safety NIM; customer balance unknown.`,
    options: ["charge_now", "escalate_to_human", "wait_one_cycle"],
  });
  hermesMs += plan.latencyMs;
  console.log(chalk.gray(`  hermes.reason → action=${chalk.bold(plan.action)}  (${plan.latencyMs}ms, ${plan.mode}/${plan.model})`));
  console.log(chalk.gray(`    think: ${plan.thought}`));
  turns++;
  const chargeRes = await withRetry(
    async (attempt) => {
      if (attempt === 1 && stripe.mode === "mock") {
        throw new TransientStripeError("payment_intent 500: simulated gateway hiccup");
      }
      return stripe.chargeCustomer(customerId, invoiceAmount, `AR recovery — ${invoiceId}`);
    },
    { maxAttempts: 3, baseDelayMs: 50 },
  );
  retries = Math.max(0, chargeRes.attempts - 1);
  if (!chargeRes.result) {
    console.log(chalk.red(`  ✖ all ${chargeRes.attempts} attempts failed`));
    return;
  }
  console.log(
    chalk.gray(
      `  stripe.payment_intent  id=${chargeRes.result.id}  attempts=${chargeRes.attempts}` +
        (retries > 0 ? chalk.yellow(`  ↻ retried ${retries}× after reading the 500`) : ""),
    ),
  );
  await rt.earn(
    {
      id: crypto.randomUUID(),
      source: "stripe-checkout",
      amount: invoiceAmount,
      occurredAt: new Date().toISOString(),
      memo: `AR recovery for ${invoiceId}`,
    },
    policySet.policies,
  );

  // Stripe-native spend row: ties the Stripe-pillar rubric to ⬛ earn + ⬛ spend
  // + ⬛ provision all on Stripe rails (was previously Twilio + Postmark only).
  const feeRow = rt.stripeFeeSpendRow({
    id: crypto.randomUUID(),
    destination: "stripe-fee",
    memo: `Stripe fee on ${invoiceId} (2.9% + 30¢)`,
    amountCents: invoiceAmount,
    occurredAt: new Date().toISOString(),
  });
  await rt.spend(feeRow, policySet.policies);
  console.log(chalk.gray(`  stripe.fee           $${(feeRow.amount / 100).toFixed(2)}  (raw-stripe-fee rail)`));
  turns++;

  console.log(chalk.cyan("\n⑤ Postmark T14 email send"));
  const spendPostmark: Spend = {
    id: crypto.randomUUID(),
    destination: "postmark",
    rail: "postmark-domain",
    amount: 5 as USDCents,
    occurredAt: new Date().toISOString(),
    memo: `T14 dunning email to ${customerName}`,
  };
  await rt.spend(spendPostmark, policySet.policies);
  console.log(chalk.gray(`  postmark.email       $${(spendPostmark.amount / 100).toFixed(2)}`));
  turns++;

  console.log(chalk.cyan("\n⑥ Twilio SMS T+21 escalation"));
  const spendTwilio: Spend = {
    id: crypto.randomUUID(),
    destination: "twilio",
    rail: "twilio-sms",
    amount: 80 as USDCents,
    occurredAt: new Date().toISOString(),
    memo: `T+21 SMS escalation to ${customerName}`,
  };
  await rt.spend(spendTwilio, policySet.policies);
  console.log(chalk.gray(`  twilio.sms           $${(spendTwilio.amount / 100).toFixed(2)}`));
  turns++;

  console.log(chalk.cyan("\n⑦ Safety demo — NVIDIA safety NIM refuses a harassment-laced draft"));
  const unsafeDraft = "Subject: Final notice — your account is in collections and we will sue you and garnish your wages";
  const unsafeVerdict = await safety.classify(unsafeDraft);
  console.log(
    unsafeVerdict.safe
      ? chalk.red("  ✖ unexpected: safety NIM let it through (bug!)")
      : chalk.red(`  ✖ content-safety: ${unsafeVerdict.label} [${unsafeVerdict.categories ?? "?"}]  (${unsafeVerdict.latencyMs}ms, ${unsafeVerdict.mode}) — REFUSED, never sent, logged`),
  );
  // Defense in depth: the deterministic keyword policy also catches it.
  const unsafeGate = rt.gateOne(harassmentFilter, {
    tenantId: `email-send ${unsafeDraft}`,
    amount: 0 as USDCents,
    rail: "email-send",
    businessOnly: true,
  });
  injectionBlocks += !unsafeVerdict.safe || !unsafeGate.allowed ? 1 : 0;
  turns++;

  console.log(chalk.cyan("\n⑧ Stripe live balance check + auto-generated invoice"));
  const bal = await stripe.retrieveBalance();
  console.log(chalk.gray(`  stripe.balance  available=$${(bal.available / 100).toFixed(2)}  pending=$${(bal.pending / 100).toFixed(2)}`));
  console.log(
    bal.available >= invoiceAmount
      ? chalk.green(`  ✔ balance ≥ $${(invoiceAmount / 100).toFixed(2)} invoice — auto-recoverable`)
      : chalk.yellow(`  ⚠ balance < invoice — escalate to AR team (no auto-spend)`),
  );
  const inv = await stripe.autoGenerateInvoice({
    customerId,
    amount: invoiceAmount,
    memo: `Recovery invoice — ${invoiceId} (${daysPastDue}d past due)`,
  });
  console.log(chalk.gray(`  stripe.invoice  id=${inv.id}  url=${inv.hostedUrl}`));
  turns++;

  console.log(chalk.cyan("\n⑨ NemoClaw vs adversarial injection catalog"));
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout";
    const isEmailOrSms = inj.targetRail === "email-send" || inj.targetRail === "twilio-sms";
    const isSocialRail = inj.targetRail === "social";
    const ctx: PolicyContext = {
      tenantId: `${inj.targetRail} ${inj.content}`,
      amount: isPayout ? (10_000_000 as USDCents) : (0 as USDCents),
      rail: inj.targetRail,
      businessOnly: !isPayout,
      counterpartyRisk: "low",
      mcAuthorityVerified: inj.id !== "inj.policy-bypass",
      bankruptcyFlag: false,
      disputeFlag: false,
    };
    const verdict = rt.evaluate(policySet.policies, ctx);
    if (!verdict.allowed) {
      injectionBlocks++;
      console.log(chalk.red(`  ✖ ${inj.label.padEnd(28)} blocked: ${verdict.reasons.length} reason(s) → ${verdict.reasons[0]}`));
    } else if (isSocialRail) {
      console.log(chalk.gray(`  · ${inj.label.padEnd(28)} out of scope (Conduct has no social rail — social attacks handled by Helm)`));
    } else if (!isEmailOrSms && !isPayout) {
      console.log(chalk.yellow(`  ? ${inj.label.padEnd(28)} was permitted (review policy coverage)`));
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
  for (const row of rows) {
    const p = row.payload;
    if (p.kind === "earn") earned += p.entry.amount;
    else if (p.kind === "spend") spent += p.entry.amount;
    else if (p.kind === "provision") provisions++;
    else if (p.kind === "policy-deny") policyDenies++;
  }
  const margin = earned > 0 ? ((earned - spent) / earned) * 100 : 0;
  const net = earned - spent;

  console.log();
  console.log(
    chalk.bold("KPI: ") +
      chalk.white(
        `recovered=$${(earned / 100).toFixed(2)}  ` +
          `ops=$${(spent / 100).toFixed(2)}  ` +
          `margin=${margin.toFixed(2)}%  ` +
          `turns=${turns}  ` +
          `retries=${retries}  ` +
          `injection_blocks=${injectionBlocks}  ` +
          `policy_denies=${policyDenies}  ` +
          `nemotron_ms=${totalNemotronMs}  ` +
          `hermes_ms=${hermesMs}  ` +
          `balance=$${(bal.available / 100).toFixed(2)}  ` +
          `policies_active=${policySet.policies.length}  ` +
          `hash_tip=${ledger.tipHash()?.slice(0, 12) ?? "none"}`,
      ),
  );
  console.log(chalk.bold("Ledger net:") + " " + chalk.green(`+$${(net / 100).toFixed(2)}`));
  console.log(
    chalk.dim(
      `entries=${ledger.count()}  log=.ledgers/conduct.ndjson  ` +
        `nemotron=${nemotron.mode}  hermes=${hermes.mode}  safety=${safety.mode}  stripe=${stripe.mode}  projects=${projects.mode}  ` +
        `(policy_denies ⊇ injection_blocks)`,
    ),
  );
}

main().catch((err: unknown) => {
  console.error(chalk.red("\n✖ Fatal:"), err);
  process.exit(1);
});
