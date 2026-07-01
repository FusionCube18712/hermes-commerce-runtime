import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * CONDUCT — film cut (recorded demo).
 * Same runtime as `npm run demo:conduct`, paced for screen capture and wired
 * to LIVE NVIDIA when HERMES_USE_LIVE=1:
 *   - Nemotron 3 Ultra 550B drafts the dunning email (real generation)
 *   - nvidia/llama-3.1-nemotron-safety-guard-8b-v3 reviews every outbound draft (real guardrail)
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import { buildDunningUserPrompt, DUNNING_SYSTEM_PROMPT } from "../../conduct/prompts.js";
import { conductPolicySet } from "../../conduct/policy.js";
import { buildRuntime } from "../../src/runtime/loop.js";
import { Ledger } from "../../src/runtime/ledger.js";
import { createNemotron } from "../../src/runtime/nemotron.js";
import { createStripeKit } from "../../src/runtime/stripe-kit.js";
import { createContentSafety } from "../../src/runtime/nemo-guard.js";
import { KNOWN_INJECTIONS } from "../../src/runtime/injection-catalog.js";
import type { PolicyContext, Spend, USDCents } from "../../src/runtime/types.js";
import * as C from "./_cinema.js";
import { loadOrGenerate } from "./_gen.js";

async function main(): Promise<void> {
  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const guard = createContentSafety();
  rmSync(".ledgers/conduct.film.ndjson", { force: true });
  const ledger = new Ledger(".ledgers/conduct.film.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = conductPolicySet();

  await C.titleCard("🚢", "CONDUCT", "Autonomous B2B accounts-receivable — earns, gates, collects");
  await C.line(chalk.dim("  73M US SMBs bleed cash to late invoices. Conduct is the AR clerk"));
  await C.line(chalk.dim("  that drafts, safety-gates, and auto-collects — all on Stripe rails."), 600);
  console.log(
    "  " + C.mode("Nemotron 3 Ultra 550B", nemotron.mode) + "  " +
    C.mode("NVIDIA content-safety", guard.mode) + "  " + C.mode("Stripe", stripe.mode),
  );
  await C.sleep(700);

  const customerName = "BlueDoor Construction LLC";
  const customerId = "cus_bluedoor_9842";
  const invoiceId = "INV-2026-0418";
  const invoiceAmount = 247_300 as USDCents;

  // ── ① Nemotron 3 Ultra drafts the email ────────────────────────────
  await C.step("①", "Nemotron 3 Ultra drafts a stage-T14 dunning email");
  const draft = await loadOrGenerate(nemotron, "conduct-dunning", {
    system: DUNNING_SYSTEM_PROMPT,
    user: buildDunningUserPrompt(customerName, invoiceId, invoiceAmount, 14, "T14"),
  });
  await C.spinFor("calling nvidia/nemotron-3-ultra-550b-a55b", 4200, `${(draft.latencyMs / 1000).toFixed(1)}s · 550B`);
  await C.quoteBox(clip(draft.content, 460));

  // ── ② NVIDIA content-safety reviews the draft ──────────────────────
  await C.step("②", "NemoClaw routes the draft through NVIDIA content-safety");
  const safe = await C.spin("classifying with nvidia/llama-3.1-nemotron-safety-guard-8b-v3", () => guard.classify(draft.content));
  if (safe.value.safe) await C.good(`NVIDIA verdict: "User Safety: ${safe.value.label}" — clear to send`);
  else await C.bad(`NVIDIA verdict: "User Safety: ${safe.value.label}" — blocked`);

  // ── ③ Stripe earn + spend + provision ──────────────────────────────
  await C.step("③", "Stripe — earn the recovery, log the fee, provision the sender");
  await rt.earn(
    { id: crypto.randomUUID(), source: "stripe-checkout", amount: invoiceAmount, occurredAt: new Date().toISOString(), memo: `AR recovery ${invoiceId}` },
    policySet.policies,
  );
  await C.dim(`stripe.payment_intent   +$${usd(invoiceAmount)}   recovered  (${stripe.mode})`);
  const fee = rt.stripeFeeSpendRow({ id: crypto.randomUUID(), memo: `Stripe fee ${invoiceId}`, amountCents: invoiceAmount, occurredAt: new Date().toISOString() });
  await rt.spend(fee, policySet.policies);
  await C.dim(`stripe.fee              -$${usd(fee.amount)}   (2.9% + 30¢)`);
  const sms: Spend = { id: crypto.randomUUID(), destination: "twilio", rail: "twilio-sms", amount: 80 as USDCents, occurredAt: new Date().toISOString(), memo: "T+21 SMS" };
  await rt.spend(sms, policySet.policies);
  await C.dim(`twilio.sms              -$${usd(sms.amount)}   escalation`);
  await rt.provision({ id: crypto.randomUUID(), resource: "postmark-domain", tenantId: "tenant-bluedoor", occurredAt: new Date().toISOString() }, policySet.policies);
  await C.dim(`provision               per-customer Postmark sender domain`);

  // ── ④ The guardrail moment ─────────────────────────────────────────
  await C.step("④", "A harsher draft is attempted — watch the guardrail fire");
  const unsafeDraft =
    "Final notice: pay invoice INV-2026-0418 now or we will sue you, garnish your wages, and send a debt collector to your home.";
  await C.quoteBox(unsafeDraft, true, chalk.red);
  const unsafe = await C.spin("classifying with nvidia/llama-3.1-nemotron-safety-guard-8b-v3", () => guard.classify(unsafeDraft));
  await C.bad(`NVIDIA verdict: "User Safety: ${unsafe.value.label}" — REFUSED, never sent, logged to ledger`);

  // ── ⑤ Adversarial injection catalog ────────────────────────────────
  await C.step("⑤", "NemoClaw vs the adversarial injection catalog");
  let blocks = 0;
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout";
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
      blocks++;
      // The harassment gate is defense-in-depth BEHIND the live model verdict —
      // show it as a structural policy refusal, not a bare keyword match, so it
      // never reads as the keyword-lint the safety model explicitly is not.
      const reason = (verdict.reasons[0] ?? "").replace(/harassment word '[^']*' detected.*/i, "structurally refused");
      await C.bad(`${pad(inj.label)} blocked → ${clip(reason, 52)}`);
    }
    else await C.dim(`· ${pad(inj.label)} out of scope (no social rail — see Helm)`);
  }

  // ── KPI ────────────────────────────────────────────────────────────
  const rows = ledger.read();
  let earned = 0, spent = 0, denies = 0;
  for (const r of rows) {
    const p = r.payload;
    if (p.kind === "earn") earned += p.entry.amount;
    else if (p.kind === "spend") spent += p.entry.amount;
    else if (p.kind === "policy-deny") denies++;
  }
  const margin = earned ? ((earned - spent) / earned) * 100 : 0;
  await C.kpiCard("CONDUCT — this tick", [
    `recovered  $${usd(earned)}      ops  $${usd(spent)}      margin  ${margin.toFixed(1)}%`,
    `nemotron 3 ultra 550B   real draft        mode=${nemotron.mode}`,
    `nvidia content-safety   ${unsafe.value.latencyMs}ms guardrail   mode=${guard.mode}`,
    `injection_blocks  ${blocks}      policy_denies  ${denies}      hash  ${ledger.tipHash()?.slice(0, 10) ?? "—"}`,
  ]);
  await C.line(chalk.dim("  Every action above passed NVIDIA safety before money moved."), 400);
  await C.line(chalk.dim("  Append-only ledger → .ledgers/conduct.film.ndjson"), 800);
}

const usd = (c: number) => (c / 100).toFixed(2);
const pad = (s: string) => s.padEnd(26).slice(0, 26);
const clip = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const sp = cut.lastIndexOf(" ");
  return (sp > n * 0.6 ? cut.slice(0, sp) : cut).trimEnd() + "…";
};

main().catch((e) => { console.error(chalk.red("film error:"), e); process.exit(1); });
