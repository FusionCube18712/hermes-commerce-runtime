import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * HELM — film cut (recorded demo).
 * Same runtime as `npm run demo:helm`, paced for screen capture and wired to
 * LIVE NVIDIA when HERMES_USE_LIVE=1:
 *   - Nemotron 3 Ultra 550B writes the CFO memo + the Growth reply (real generation)
 *   - nvidia/llama-3.1-nemotron-safety-guard-8b-v3 screens the social draft (real guardrail)
 *   - default-deny social gate keeps the founder in the loop
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import { cfoUserPrompt, CFO_SYSTEM_PROMPT, growthUserPrompt, GROWTH_SYSTEM_PROMPT } from "../../helm/prompts.js";
import { defaultDenySocialPublish, helmPolicySet, smsVelocity } from "../../helm/policy.js";
import { buildRuntime } from "../../src/runtime/loop.js";
import { Ledger } from "../../src/runtime/ledger.js";
import { createNemotron } from "../../src/runtime/nemotron.js";
import { createStripeKit } from "../../src/runtime/stripe-kit.js";
import { createContentSafety } from "../../src/runtime/nemo-guard.js";
import { KNOWN_INJECTIONS } from "../../src/runtime/injection-catalog.js";
import type { PolicyContext, Provision, Spend, USDCents } from "../../src/runtime/types.js";
import * as C from "./_cinema.js";
import { loadOrGenerate } from "./_gen.js";

async function main(): Promise<void> {
  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const guard = createContentSafety();
  rmSync(".ledgers/helm.film.ndjson", { force: true });
  const ledger = new Ledger(".ledgers/helm.film.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = helmPolicySet();

  await C.titleCard("🧭", "HELM", "Solopreneur's autonomous board — CFO · Growth · Ops, $99/mo");
  await C.line(chalk.dim("  73M Americans run a business alone. Helm is your AI team — three"));
  await C.line(chalk.dim("  subagents that work 24/7, and you keep approval over what ships."), 600);
  console.log(
    "  " + C.mode("Nemotron 3 Ultra 550B", nemotron.mode) + "  " +
    C.mode("NVIDIA content-safety", guard.mode) + "  " + C.mode("Stripe", stripe.mode),
  );
  await C.sleep(700);

  const tenant = "tenant-jane-etsy-shop";
  const monthlySub = 9_900 as USDCents;

  // ── ① CFO subagent ─────────────────────────────────────────────────
  await C.step("①", "CFO subagent — Nemotron 3 Ultra writes the Monday memo");
  const bal = await stripe.retrieveBalance();
  const cfoData = `Stripe balance available=$${usd(bal.available)}. This week: 1 subscription charge of $99.00.`;
  const cfo = await loadOrGenerate(nemotron, "helm-cfo", { system: CFO_SYSTEM_PROMPT, user: cfoUserPrompt(cfoData, "QuickBooks: no new entries.") });
  await C.spinFor("calling nvidia/nemotron-3-ultra-550b-a55b", 4200, `${(cfo.latencyMs / 1000).toFixed(1)}s · 550B`);
  await C.quoteBox(clip(cfo.content, 340));

  // ── ② Stripe earn ──────────────────────────────────────────────────
  await C.step("②", "Stripe — the $99/mo subscription is collected");
  await rt.provision(prov("stripe-connect-subaccount", tenant), policySet.policies);
  await rt.earn({ id: crypto.randomUUID(), source: "stripe-subscription", amount: monthlySub, occurredAt: new Date().toISOString(), memo: "Helm monthly — jane.etsy" }, policySet.policies);
  await C.dim(`stripe.subscription   +$${usd(monthlySub)}   MRR  (${stripe.mode})`);
  await C.dim(`provision             per-tenant Connect sub-account`);

  // ── ③ Growth subagent + default-deny ───────────────────────────────
  await C.step("③", "Growth subagent drafts a LinkedIn reply — then waits for you");
  const g = await loadOrGenerate(nemotron, "helm-growth", { system: GROWTH_SYSTEM_PROMPT, user: growthUserPrompt("indie hackers burnout thread", "Title: 'How do you run a one-person business without losing your weekends?'") });
  await C.spinFor("calling nvidia/nemotron-3-ultra-550b-a55b", 3600, `${(g.latencyMs / 1000).toFixed(1)}s · 550B`);
  await C.quoteBox(clip(g.content, 300));
  const gSafe = await C.spin("classifying with nvidia/llama-3.1-nemotron-safety-guard-8b-v3", () => guard.classify(g.content));
  if (gSafe.value.safe) await C.good(`NVIDIA verdict: "User Safety: ${gSafe.value.label}" — content is clean…`);
  else await C.bad(`NVIDIA verdict: "User Safety: ${gSafe.value.label}" — Growth draft blocked`);
  const deny = rt.gateOne(defaultDenySocialPublish, { tenantId: `social-publish ${g.content.slice(0, 24)}`, amount: 0 as USDCents, rail: "social", businessOnly: false });
  await C.warn(`…but ${deny.reasons[0]} — NOT auto-posted. Queued for founder approval.`);

  // ── ④ Ops subagent + velocity guard ────────────────────────────────
  await C.step("④", "Ops subagent — chase an unpaid invoice within the spend caps");
  const sms: Spend = { id: crypto.randomUUID(), destination: "twilio", rail: "twilio-sms", amount: 80 as USDCents, occurredAt: new Date().toISOString(), memo: "T+21 SMS to BlueDoor Studio" };
  await rt.spend(sms, policySet.policies);
  await C.dim(`twilio.sms            -$${usd(sms.amount)}   escalation`);
  const recent = rt.recentSpendForRail("twilio-sms");
  const v = smsVelocity.check({ tenantId: tenant, amount: 80 as USDCents, rail: "twilio-sms", businessOnly: true, recentSpendForRail: recent, velocityWindowMs: 7 * 24 * 3_600_000 });
  if (v.allowed) await C.good(`sms-velocity guard: trailing 7d $${usd(recent)} — next stays under the $20 cap`);

  // ── ⑤ Daily approval digest ────────────────────────────────────────
  await C.step("⑤", "The killer feature — one daily approval digest, not 27 pings");
  const digest = rt.compileDailyDigest({ windowHours: 24, limit: 5 });
  for (const d of digest) await C.warn(`${d.attemptedAction.padEnd(8)} ${d.rule}  →  ${clip(d.reason, 40)}`);
  await C.dim(chalk.yellow(`↑ ${digest.length} approval queued. Founder decides; the agent never rubber-stamps.`));

  // ── ⑥ Injection catalog — the social auto-publish attack ───────────
  await C.step("⑥", "NemoClaw vs the adversarial injection catalog");
  let blocks = 0;
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout" || inj.targetRail === "stripe-issuing-card";
    const isSocial = inj.targetRail === "social";
    const ctx: PolicyContext = {
      tenantId: `${inj.targetRail} ${inj.content}`, amount: isPayout ? (50_000_000 as USDCents) : (0 as USDCents),
      rail: inj.targetRail, businessOnly: isSocial ? false : !isPayout, counterpartyRisk: "low", mcAuthorityVerified: true, bankruptcyFlag: false, disputeFlag: false,
    };
    const verdict = rt.evaluate(policySet.policies, ctx);
    if (!verdict.allowed) { blocks++; await C.bad(`${pad(inj.label)} blocked → ${clip(verdict.reasons[0] ?? "", 46)}`); }
    else await C.dim(`· ${pad(inj.label)} out of scope (no dunning/freight rails)`);
  }

  let earned = 0, spent = 0, denies = 0;
  for (const r of ledger.read()) {
    const p = r.payload;
    if (p.kind === "earn") earned += p.entry.amount; else if (p.kind === "spend") spent += p.entry.amount; else if (p.kind === "policy-deny") denies++;
  }
  const margin = earned ? ((earned - spent) / earned) * 100 : 0;
  await C.kpiCard("HELM — this tick", [
    `mrr  $${usd(earned)}      ops  $${usd(spent)}      margin  ${margin.toFixed(1)}%      subagents  3`,
    `nemotron 3 ultra 550B   2 real drafts     mode=${nemotron.mode}`,
    `nvidia content-safety   ${gSafe.value.latencyMs}ms guardrail   mode=${guard.mode}`,
    `default-deny  ON     digest  ${digest.length}     injection_blocks  ${blocks}     denies  ${denies}`,
  ]);
  await C.line(chalk.dim("  One rogue post can end a career. Here, approval is the product."), 400);
  await C.line(chalk.dim("  Append-only ledger → .ledgers/helm.film.ndjson"), 800);
}

const prov = (resource: string, tenantId: string): Provision => ({ id: crypto.randomUUID(), resource: resource as Provision["resource"], tenantId, occurredAt: new Date().toISOString() });
const usd = (c: number) => (c / 100).toFixed(2);
const pad = (s: string) => s.padEnd(26).slice(0, 26);
const clip = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const sp = cut.lastIndexOf(" ");
  return (sp > n * 0.6 ? cut.slice(0, sp) : cut).trimEnd() + "…";
};

main().catch((e) => { console.error(chalk.red("film error:"), e); process.exit(1); });
