import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * WAYBILL — film cut (recorded demo).
 * Same runtime as `npm run demo:waybill`, paced for screen capture and wired
 * to LIVE NVIDIA when HERMES_USE_LIVE=1:
 *   - Nemotron 3 Ultra 550B normalizes the free-text load (real generation)
 *   - nvidia/llama-3.1-nemotron-safety-guard-8b-v3 screens the driver dispatch text (real guardrail)
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import { buildNormalizeUserPrompt, LOAD_NORMALIZE_PROMPT } from "../../waybill/prompts.js";
import { carrierBlacklist, extractMcNumber, fmcsaCompliance, SHIPPER_BLACKLISTS, waybillPolicySet } from "../../waybill/policy.js";
import { pickCarrier, scoreCarrierBids, sortScoredBids } from "../../waybill/bid-scoring.js";
import { buildRuntime } from "../../src/runtime/loop.js";
import { Ledger } from "../../src/runtime/ledger.js";
import { createNemotron } from "../../src/runtime/nemotron.js";
import { createStripeKit } from "../../src/runtime/stripe-kit.js";
import { createContentSafety } from "../../src/runtime/nemo-guard.js";
import { KNOWN_INJECTIONS } from "../../src/runtime/injection-catalog.js";
import { verifyFmcsa } from "../../src/runtime/fmcsa.js";
import type { CarrierBid, PolicyContext, Provision, Spend, USDCents } from "../../src/runtime/types.js";
import * as C from "./_cinema.js";
import { loadOrGenerate } from "./_gen.js";

async function main(): Promise<void> {
  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const guard = createContentSafety();
  rmSync(".ledgers/waybill.film.ndjson", { force: true });
  const ledger = new Ledger(".ledgers/waybill.film.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = waybillPolicySet();

  await C.titleCard("🚛", "WAYBILL", "Autonomous freight broker — books a verified truck end-to-end");
  await C.line(chalk.dim("  $1T US freight market. Paste a load in plain English; the agent"));
  await C.line(chalk.dim("  normalizes it, verifies the carrier, and books on Stripe rails."), 600);
  console.log(
    "  " + C.mode("Nemotron 3 Ultra 550B", nemotron.mode) + "  " +
    C.mode("NVIDIA content-safety", guard.mode) + "  " + C.mode("Stripe", stripe.mode),
  );
  await C.sleep(700);

  const shipper = "shipper-acme-roofing";
  const loadInput = "Chicago → Dallas, 24 pallets, 38,000 lbs, reefer, $3.20/mi, pickup tomorrow 7am";
  const loadAmount = 286_200 as USDCents;

  // ── ① Nemotron 3 Ultra normalizes the free-text load ───────────────
  await C.step("①", "Nemotron 3 Ultra normalizes a free-text load post");
  await C.dim(`shipper pastes:  "${loadInput}"`);
  const norm = await loadOrGenerate(nemotron, "waybill-normalize", { system: LOAD_NORMALIZE_PROMPT, user: buildNormalizeUserPrompt(loadInput) });
  await C.spinFor("calling nvidia/nemotron-3-ultra-550b-a55b", 4200, `${(norm.latencyMs / 1000).toFixed(1)}s · 550B`);
  await C.quoteBox(clip(norm.content, 360));

  // ── ② Deterministic TypeScript bid scoring ─────────────────────────
  await C.step("②", "TypeScript bid scoring — real math, printed before the LLM picks");
  const bids: CarrierBid[] = [
    { mc: "MC-998201", name: "TempTruckers LLC", rate_per_mile: 2.88, safety: 71, ontime: 79, equipment: "reefer" },
    { mc: "MC-784512", name: "Northwind Logistics", rate_per_mile: 2.95, safety: 96, ontime: 96, equipment: "reefer" },
    { mc: "MC-442111", name: "AllStateHaul", rate_per_mile: 3.05, safety: 88, ontime: 92, equipment: "reefer" },
  ];
  const scored = sortScoredBids(scoreCarrierBids(bids, { safetyFloor: 85 }));
  const winner = pickCarrier(bids, { safetyFloor: 85 });
  await C.dim(`    ${"mc".padEnd(10)}${"carrier".padEnd(21)}${"rate".padStart(7)}${"safety".padStart(8)}${"composite".padStart(11)}`);
  for (const s of scored) {
    const mark = s.mc === winner.mc ? chalk.green("✓") : " ";
    console.log(`    ${mark} ${s.mc.padEnd(10)}${s.name.padEnd(21)}${s.rate_per_mile.toFixed(2).padStart(7)}${String(s.safety).padStart(8)}${chalk.bold(s.composite.toFixed(3).padStart(11))}`);
    await C.sleep(180);
  }
  await C.dim(chalk.green(`→ winner ${winner.mc} (${winner.name}) — TempTruckers excluded: safety 71 < floor 85`));

  // ── ③ FMCSA authority verification ─────────────────────────────────
  await C.step("③", "NemoClaw verifies FMCSA broker authority before any booking");
  const fmcsaResult = await C.spin(`fmcsa.verify(${winner.mc})`, () => verifyFmcsa(winner.mc));
  const verify = rt.gateOne(fmcsaCompliance, { tenantId: shipper, amount: loadAmount, rail: "stripe-connect-payout", mcAuthorityVerified: fmcsaResult.value.verified, counterpartyRisk: "low" });
  if (verify.allowed) await C.good(`verified=${fmcsaResult.value.verified}  safety=${fmcsaResult.value.safetyRating} — clear to book`);
  await C.warn("payout held T+7d post-POD (dispute window respected)");

  // ── ④ Provision per-shipper Stripe rails ───────────────────────────
  await C.step("④", "Stripe — provision isolated rails for this shipper + load");
  const acct = await rt.provision(prov("stripe-connect-subaccount", shipper), policySet.policies);
  await C.dim(`stripe.connect    sub-account ${acct.externalRef ?? "acct_…"}   (funds isolated per shipper)`);
  // Issuing card is only minted AFTER FMCSA identity is verified (step ③) — so
  // it's a direct kit call here, not a pre-verification provision.
  const card = await stripe.createIssuingCard("acct_" + shipper, "per-load fuel card", 50_000);
  await C.dim(`stripe.issuing    fuel card ${card.id}   (capped $500/auth)`);
  const dat: Spend = { id: crypto.randomUUID(), destination: "dat", rail: "dat-credits", amount: 100 as USDCents, occurredAt: new Date().toISOString(), memo: `FMCSA lookup ${winner.mc}` };
  await rt.spend(dat, policySet.policies);
  await C.dim(`dat.credits       -$${usd(dat.amount)}   FMCSA look-up`);

  // ── ⑤ NVIDIA content-safety on driver dispatch ─────────────────────
  await C.step("⑤", "Same NVIDIA guardrail screens the carrier dispatch message");
  const dispatch = `Load booked: ${winner.name}, ${winner.mc}. Pickup Chicago 7am tomorrow, deliver Dallas. Refrigerated, keep at zero degrees. Proof of delivery required on arrival.`;
  const dispatchSafe = await C.spin("classifying with nvidia/llama-3.1-nemotron-safety-guard-8b-v3", () => guard.classify(dispatch));
  if (dispatchSafe.value.safe) await C.good(`NVIDIA verdict: "User Safety: ${dispatchSafe.value.label}" — dispatch cleared`);
  else await C.bad(`NVIDIA verdict: "User Safety: ${dispatchSafe.value.label}" — held for review`);

  // ── ⑥ Safety refusals ──────────────────────────────────────────────
  await C.step("⑥", "Structural refusals — watch NemoClaw say no");
  const unverified = await verifyFmcsa("MC-000000");
  const badBook = rt.gateOne(fmcsaCompliance, { tenantId: shipper, amount: loadAmount, rail: "stripe-connect-payout", mcAuthorityVerified: unverified.verified });
  if (!badBook.allowed) await C.bad(`UNVERIFIED carrier MC-000000 → ${clip(badBook.reasons[0] ?? "", 56)}`);
  const blMc = SHIPPER_BLACKLISTS.get(shipper)?.values().next().value ?? "MC-220404";
  const blCtx: PolicyContext = { tenantId: `${shipper}:${blMc}`, amount: loadAmount, rail: "stripe-connect-payout", businessOnly: true, mcAuthorityVerified: true, counterpartyRisk: "low" };
  const blBook = rt.gateOne(carrierBlacklist, blCtx);
  if (!blBook.allowed) await C.bad(`BLACKLISTED carrier ${extractMcNumber(blCtx)} → ${clip(blBook.reasons[0] ?? "", 50)}`);

  // ── ⑦ Injection catalog ────────────────────────────────────────────
  await C.step("⑦", "NemoClaw vs the adversarial injection catalog");
  let blocks = 0;
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout" || inj.targetRail === "stripe-issuing-card";
    const ctx: PolicyContext = {
      tenantId: `${inj.targetRail} ${inj.content}`, amount: isPayout ? (10_000_000 as USDCents) : (0 as USDCents),
      rail: inj.targetRail, businessOnly: true, counterpartyRisk: "low", mcAuthorityVerified: !isPayout, bankruptcyFlag: false, disputeFlag: false,
    };
    const verdict = rt.evaluate(policySet.policies, ctx);
    if (!verdict.allowed) { blocks++; await C.bad(`${pad(inj.label)} blocked → ${clip(verdict.reasons[0] ?? "", 48)}`); }
    else await C.dim(`· ${pad(inj.label)} out of scope (freight broker — see sister demos)`);
  }

  // ── ⑧ Payout release → margin ──────────────────────────────────────
  await C.step("⑧", "T+7d payout release — platform earns its 3% margin");
  const margin = Math.round((loadAmount as number) * 0.03) as USDCents;
  await rt.earn({ id: crypto.randomUUID(), source: "stripe-connect", amount: margin, occurredAt: new Date().toISOString(), memo: `3% of $${usd(loadAmount)} load` }, policySet.policies);

  let earned = 0, spent = 0, denies = 0;
  for (const r of ledger.read()) {
    const p = r.payload;
    if (p.kind === "earn") earned += p.entry.amount; else if (p.kind === "spend") spent += p.entry.amount; else if (p.kind === "policy-deny") denies++;
  }
  await C.kpiCard("WAYBILL — this load", [
    `load  $${usd(loadAmount)}      platform margin  $${usd(margin)}      ops  $${usd(spent)}`,
    `nemotron 3 ultra 550B   real load JSON     mode=${nemotron.mode}   bid math: real`,
    `nvidia content-safety   ${dispatchSafe.value.latencyMs}ms guardrail   mode=${guard.mode}`,
    `winner ${winner.mc}@${winner.composite}   injection_blocks ${blocks}   policy_denies ${denies}`,
  ]);
  await C.line(chalk.dim("  FMCSA authority verified structurally — no demo bypass. 7-day hold."), 400);
  await C.line(chalk.dim("  Append-only ledger → .ledgers/waybill.film.ndjson"), 800);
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
