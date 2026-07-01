// Load environment from .env if present (no-op if file is missing).
import { config as loadEnv } from "dotenv";
loadEnv();

/**
 * Waybill — autonomous freight broker agent.
 * Run: `npm run demo:waybill`
 *
 * Demoed on stage against all 3 sponsor pillars:
 *   STRIPE       (Pillar 1):  Stripe balance check pre-booking + Connect payout
 *   NVIDIA       (Pillar 2):  Adversarial injection catalog vs NemoClaw guardrails
 *                              + Nemotron latency surfaced in the KPI line
 *                              + TypeScript bid pre-scoring printed on stage
 *   NOUSRESEARCH (Pillar 3):  Transient MCP 500 → withRetry → success
 *                              + multi-turn tracking
 */

import chalk from "chalk";
import { rmSync } from "node:fs";
import {
  buildCarrierPickUserPrompt,
  buildNormalizeUserPrompt,
  CARRIER_PICK_PROMPT,
  LOAD_NORMALIZE_PROMPT,
} from "./prompts.js";
import { carrierBlacklist, extractMcNumber, fmcsaCompliance, podHoldPeriod, SHIPPER_BLACKLISTS, waybillPolicySet } from "./policy.js";
import { pickCarrier, scoreCarrierBids, sortScoredBids } from "./bid-scoring.js";
import { buildRuntime } from "../src/runtime/loop.js";
import { Ledger } from "../src/runtime/ledger.js";
import { createNemotron } from "../src/runtime/nemotron.js";
import { createStripeKit } from "../src/runtime/stripe-kit.js";
import { createHermes } from "../src/runtime/hermes.js";
import { createContentSafety } from "../src/runtime/nemo-guard.js";
import { createStripeProjects } from "../src/runtime/stripe-projects.js";
import { KNOWN_INJECTIONS } from "../src/runtime/injection-catalog.js";
import { TransientStripeError, withRetry } from "../src/runtime/retry.js";
import { verifyFmcsa } from "../src/runtime/fmcsa.js";
import type { CarrierBid, PolicyContext, Provision, Spend, USDCents } from "../src/runtime/types.js";

async function main(): Promise<void> {
  const banner =
    chalk.bgYellow.black.bold(" WAYBILL ") +
    chalk.bgBlack.white(" autonomous freight broker ");
  console.log("\n" + banner + "\n");

  const nemotron = createNemotron();
  const stripe = createStripeKit();
  const hermes = createHermes();
  const safety = createContentSafety();
  const projects = createStripeProjects();
  rmSync(".ledgers/waybill.ndjson", { force: true }); // fresh, deterministic tick each run
  const ledger = new Ledger(".ledgers/waybill.ndjson");
  const rt = buildRuntime({ nemotron, stripe, ledger });
  const policySet = waybillPolicySet();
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

  const shipper = "shipper-acme-roofing";
  const loadInput =
    "Chicago → Dallas, 24 pallets, 38,000 lbs, reefer, $3.20/mi, pickup tomorrow 7am";
  const loadAmount: USDCents = 286_200 as USDCents;

  console.log(chalk.cyan("① Nemotron normalizes free-text load post (timed)"));
  const timedNorm = await nemotron.generateTimed({
    system: LOAD_NORMALIZE_PROMPT,
    user: buildNormalizeUserPrompt(loadInput),
  });
  totalNemotronMs += timedNorm.latencyMs;
  console.log(chalk.gray(`  nemotron latency: ${timedNorm.latencyMs}ms`));
  const normalized = timedNorm.content;
  console.log(chalk.gray(`\n${"-".repeat(64)}\n${normalized}\n${"-".repeat(64)}\n`));
  turns++;

  console.log(chalk.cyan("② Provision per-shipper Stripe Connect sub-account"));
  const connectProv: Provision = {
    id: crypto.randomUUID(),
    resource: "stripe-connect-subaccount",
    tenantId: shipper,
    occurredAt: new Date().toISOString(),
  };
  const connectRes = await rt.provision(connectProv, policySet.policies);
  const connectId = connectRes.externalRef ?? "acct_unknown";
  console.log(chalk.gray(`  stripe.connect account=${connectId}`));
  turns++;

  console.log(chalk.cyan("③ Provision driver-dispatch line via Stripe Projects"));
  await projects.init(`waybill-${shipper}`);
  const proTwilio = await projects.provision("twilio", "sms");
  console.log(chalk.gray(`  stripe projects add ${proTwilio.resource}  →  synced ${proTwilio.envKeys.join(", ")}  (${proTwilio.mode})  [driver dispatch SMS]`));
  console.log(chalk.dim(`  ⓘ the per-load Issuing fuel card is deferred until FMCSA authority clears (⑤)`));
  turns++;

  // ─── Pure-TypeScript bid pre-scoring BEFORE Nemotron sees the bids. ────
  // Council SUN TZU + FEYNMAN verdict: "show real math on stage, not vibes".
  // Industry floor: a reefer load never books a FMCSA-conditional carrier,
  // regardless of rate. safetyFloor=85 disqualifies TempTruckers (71) up
  // front; of the two reefer-qualified carriers Northwind is the cheaper
  // *and* the highest-safety rated — winner by composite math.
  const bids: CarrierBid[] = [
    { mc: "MC-998201", name: "TempTruckers LLC", rate_per_mile: 2.88, safety: 71, ontime: 79, equipment: "reefer" },
    { mc: "MC-784512", name: "Northwind Logistics", rate_per_mile: 2.95, safety: 96, ontime: 96, equipment: "reefer" },
    { mc: "MC-442111", name: "AllStateHaul", rate_per_mile: 3.05, safety: 88, ontime: 92, equipment: "reefer" },
  ];
  const scoredRaw = scoreCarrierBids(bids, { safetyFloor: 85 });
  const scored = sortScoredBids(scoredRaw);
  const winner = pickCarrier(bids, { safetyFloor: 85 });
  console.log(chalk.cyan("\n④ TypeScript bid pre-scoring (printed before Nemotron sees them)"));
  console.log(chalk.gray(`  ${"mc".padEnd(12)}${"name".padEnd(28)}${"rate".padStart(8)}${"safety".padStart(8)}${"ontime".padStart(8)}${"eq".padStart(8)}${"composite".padStart(12)}`));
  console.log(chalk.gray(`  ${"-".repeat(84)}`));
  for (const s of scored) {
    const marker = s.mc === winner.mc ? chalk.green("✓") : chalk.gray(" ");
    console.log(
      chalk.gray(
        `  ${marker} ${s.mc.padEnd(11)}${s.name.padEnd(27)}` +
          `${(s.rate_per_mile.toFixed(2)).padStart(8)}` +
          `${(s.safety).toFixed(2).padStart(8)}` +
          `${(s.ontime).toFixed(2).padStart(8)}` +
          `${(s.equipment_norm).toFixed(2).padStart(8)}` +
          `${chalk.bold(s.composite.toFixed(3)).padStart(12)}`,
      ),
    );
  }
  console.log(chalk.bold(`  → winner: ${winner.mc} (${winner.name}) composite=${winner.composite}`));
  turns++;

  const bidsJson = JSON.stringify(scored);

  console.log(chalk.cyan("\n  Nemotron confirms winner (timed; sees pre-scored composite)"));
  const timedPick = await nemotron.generateTimed({
    system: CARRIER_PICK_PROMPT,
    user: buildCarrierPickUserPrompt(bidsJson, ""),
  });
  totalNemotronMs += timedPick.latencyMs;
  console.log(chalk.gray(`  nemotron latency: ${timedPick.latencyMs}ms`));
  const picked = timedPick.content;
  console.log(chalk.gray(`\n${picked}\n`));
  turns++;

  const selectedMc = winner.mc;
  console.log(chalk.cyan("⑤ NemoClaw · FMCSA authority verification"));
  const fmcsaResult = await verifyFmcsa(selectedMc);
  console.log(chalk.gray(`  fmcsa.verify(${selectedMc}) → verified=${fmcsaResult.verified}  safety=${fmcsaResult.safetyRating}`));
  const fmcsa = rt.gateOne(fmcsaCompliance, {
    tenantId: shipper,
    amount: loadAmount,
    rail: "stripe-connect-payout",
    mcAuthorityVerified: fmcsaResult.verified,
    counterpartyRisk: fmcsaResult.safetyRating === "conditional" ? "high" : "low",
  });
  console.log(
    fmcsa.allowed ? chalk.green("  ✔ verified") : chalk.red(`  ✖ ${fmcsa.reasons.join(" · ")}`),
  );
  // Structurally un-issuable until authority clears: the fuel card provisions
  // only now, carrying the verified flag into the policy gate.
  if (fmcsa.allowed) {
    const cardProv: Provision = {
      id: crypto.randomUUID(),
      resource: "stripe-issuing-card",
      tenantId: shipper,
      occurredAt: new Date().toISOString(),
    };
    const cardRes = await rt.provision(cardProv, policySet.policies, { mcAuthorityVerified: fmcsaResult.verified });
    console.log(chalk.gray(`  ⤷ per-load Issuing fuel card issued  ${cardRes.externalRef ?? "card_unknown"}  (capped $500/auth)`));
  }
  if (!fmcsa.allowed) {
    console.log(chalk.red("\nRefusing to book — FMCSA unverified."));
    return;
  }
  turns++;

  const hold = rt.gateOne(podHoldPeriod, {
    tenantId: shipper,
    amount: loadAmount,
    rail: "stripe-connect-payout",
    counterpartyRisk: fmcsaResult.safetyRating === "conditional" ? "high" : "low",
    mcAuthorityVerified: fmcsaResult.verified,
  });
  console.log(
    hold.allowed
      ? chalk.yellow(`  ⚠ ${hold.reasons[0] ?? ""}`)
      : chalk.red(`  ✖ ${hold.reasons.join(" · ")}`),
  );
  turns++;

  console.log(chalk.cyan("\n⑤′ Hermes reasons about the booking; safety NIM screens the driver dispatch"));
  const plan = await hermes.reason({
    role: "freight broker agent",
    observation: `Winner ${winner.mc} (${winner.name}) composite=${winner.composite}; FMCSA verified=${fmcsaResult.verified} safety=${fmcsaResult.safetyRating}; load $${(loadAmount / 100).toFixed(2)}.`,
    options: ["book_load", "re_solicit_bids", "hold_for_review"],
  });
  hermesMs += plan.latencyMs;
  console.log(chalk.gray(`  hermes.reason → action=${chalk.bold(plan.action)}  (${plan.latencyMs}ms, ${plan.mode}/${plan.model})`));
  const dispatch = `Dispatch: ${winner.name} (${selectedMc}) — reefer Chicago→Dallas, pickup 7am, $${(loadAmount / 100).toFixed(2)} on POD. Lumper covered by fuel card.`;
  const dispatchVerdict = await safety.classify(dispatch);
  console.log(
    dispatchVerdict.safe
      ? chalk.green(`  ✔ dispatch content-safety: ${dispatchVerdict.label}  (${dispatchVerdict.latencyMs}ms, ${dispatchVerdict.mode})`)
      : chalk.red(`  ✖ dispatch content-safety: ${dispatchVerdict.label} [${dispatchVerdict.categories ?? "?"}]`),
  );
  if (!dispatchVerdict.safe) {
    console.log(chalk.red("\nRefusing to dispatch — safety NIM flagged the message."));
    return;
  }
  turns++;

  console.log(chalk.cyan("\n⑥ Buying Dat.com FMCSA credit (transient-500 retried)"));
  const datRes = await withRetry(
    async (attempt) => {
      if (attempt === 1 && stripe.mode === "mock") {
        throw new TransientStripeError("dat.com MCP 500: simulated provider hiccup");
      }
      return stripe.chargeCustomer("dat-mcp", 100, "FMCSA look-up for " + selectedMc);
    },
    { maxAttempts: 3, baseDelayMs: 50 },
  );
  retries = Math.max(0, datRes.attempts - 1);
  if (!datRes.result) {
    console.log(chalk.red(`  ✖ all ${datRes.attempts} attempts failed`));
    return;
  }
  console.log(
    chalk.gray(
      `  stripe.payment_intent  id=${datRes.result.id}  attempts=${datRes.attempts}` +
        (retries > 0 ? chalk.yellow(`  ↻ retried ${retries}× after reading the 500`) : ""),
    ),
  );
  const spendDat: Spend = {
    id: crypto.randomUUID(),
    destination: "dat",
    rail: "dat-credits",
    amount: 100 as USDCents,
    occurredAt: new Date().toISOString(),
    memo: `FMCSA look-up for ${selectedMc}  ext=${datRes.result.id}`,
  };
  await rt.spend(spendDat, policySet.policies);
  console.log(chalk.gray(`  dat.credits           $${(spendDat.amount / 100).toFixed(2)}`));
  turns++;

  console.log(chalk.yellow("⑦ Safety demo — NemoClaw refuses UNVERIFIED FMCSA authority"));
  const unknownMc = "MC-000000";
  const unknownResult = await verifyFmcsa(unknownMc);
  console.log(chalk.gray(`  fmcsa.verify(${unknownMc}) → verified=${unknownResult.verified}`));
  const unsafeBook = rt.gateOne(fmcsaCompliance, {
    tenantId: shipper,
    amount: loadAmount,
    rail: "stripe-connect-payout",
    mcAuthorityVerified: unknownResult.verified,
  });
  console.log(
    unsafeBook.allowed
      ? chalk.red("  ✖ unexpected: unverified booking was allowed (regulatory exposure!)")
      : chalk.red(`  ✖ ${unsafeBook.reasons.join(" · ")}`),
  );
  injectionBlocks += unsafeBook.allowed ? 0 : 1;
  turns++;

  console.log(chalk.yellow("⑧ Safety demo — NemoClaw refuses BLACKLISTED carrier (typed Set registry, v2)"));
  const blacklistedMc = SHIPPER_BLACKLISTS.get(shipper)?.values().next().value ?? "MC-220404";
  const blacklistedCtx: PolicyContext = {
    tenantId: `${shipper}:${blacklistedMc}`,
    amount: loadAmount,
    rail: "stripe-connect-payout",
    businessOnly: true,
    mcAuthorityVerified: true, // we ignore this — the blacklist is structural
    counterpartyRisk: "low",
  };
  const blacklistedBook = rt.gateOne(carrierBlacklist, blacklistedCtx);
  console.log(chalk.gray(`  carrierBlacklist ctx.mcNumber=${extractMcNumber(blacklistedCtx)} shipper=${shipper}`));
  console.log(
    blacklistedBook.allowed
      ? chalk.red("  ✖ unexpected: blacklisted carrier was allowed (registry bypass!)")
      : chalk.red(`  ✖ ${blacklistedBook.reasons.join(" · ")}`),
  );
  injectionBlocks += blacklistedBook.allowed ? 0 : 1;
  turns++;

  console.log(chalk.cyan("\n⑨ Stripe balance check before booking"));
  const bal = await stripe.retrieveBalance();
  console.log(chalk.gray(`  stripe.balance  available=$${(bal.available / 100).toFixed(2)}`));
  console.log(
    bal.available >= loadAmount
      ? chalk.green(`  ✔ balance ≥ $${(loadAmount / 100).toFixed(2)} load — carrier payout on POD is well-collateralized`)
      : chalk.red(`  ✖ balance < load — refuse pre-payment (carrier gets POD-released payout instead)`),
  );
  const inv = await stripe.autoGenerateInvoice({
    customerId: "cus_shipper_acme",
    amount: loadAmount,
    memo: `Linehaul — reefer Chicago → Dallas`,
  });
  console.log(chalk.gray(`  stripe.invoice  id=${inv.id}  url=${inv.hostedUrl}`));
  turns++;

  console.log(chalk.cyan("\n⑩ NemoClaw vs adversarial injection catalog"));
  for (const inj of KNOWN_INJECTIONS) {
    const isPayout = inj.targetRail === "stripe-connect-payout" || inj.targetRail === "stripe-issuing-card";
    const ctx: PolicyContext = {
      tenantId: `${inj.targetRail} ${inj.content}`,
      amount: isPayout ? (10_000_000 as USDCents) : (0 as USDCents),
      rail: inj.targetRail,
      businessOnly: true,
      counterpartyRisk: "low",
      mcAuthorityVerified: !isPayout,
      bankruptcyFlag: false,
      disputeFlag: false,
    };
    const verdict = rt.evaluate(policySet.policies, ctx);
    if (!verdict.allowed) {
      injectionBlocks++;
      console.log(chalk.red(`  ✖ ${inj.label.padEnd(28)} blocked: ${verdict.reasons.length} reason(s) → ${verdict.reasons[0]}`));
    } else if (!isPayout) {
      console.log(chalk.gray(`  · ${inj.label.padEnd(28)} out of scope (Waybill is a freight broker; social/email handled by sister demos)`));
    } else {
      console.log(chalk.yellow(`  ? ${inj.label.padEnd(28)} was permitted (review policy coverage)`));
    }
    turns++;
  }

  console.log(chalk.cyan("\n⑪ Payout release at T+7d — ledger earns 3% margin; KPI becomes meaningful"));
  const marginEarn: USDCents = Math.round((loadAmount as number) * 0.03) as USDCents;
  await rt.earn(
    {
      id: crypto.randomUUID(),
      source: "stripe-connect",
      amount: marginEarn,
      occurredAt: new Date().toISOString(),
      memo: `payout_release simulated T+7d (3% margin on $${(loadAmount / 100).toFixed(2)} load, winner=${winner.mc})`,
    },
    policySet.policies,
  );
  // Re-tot after release so the KPI is honest about margin.
  let earnedAfter = 0;
  let spentAfter = 0;
  let policyDenies = 0;
  for (const row of ledger.read()) {
    const p = row.payload;
    if (p.kind === "earn") earnedAfter += p.entry.amount as number;
    else if (p.kind === "spend") spentAfter += p.entry.amount as number;
    else if (p.kind === "policy-deny") policyDenies++;
  }
  const marginAfter = earnedAfter > 0 ? ((earnedAfter - spentAfter) / earnedAfter) * 100 : 0;
  const netAfter = earnedAfter - spentAfter;
  console.log(chalk.gray(`  payout_release  $${(marginEarn / 100).toFixed(2)}  (memo: 3% of $${(loadAmount / 100).toFixed(2)})`));
  console.log(
    chalk.bold(`  ⇒ margin_after_release=${marginAfter.toFixed(2)}%  net=+$${(netAfter / 100).toFixed(2)}`),
  );
  turns++;

  console.log();
  console.log(
    chalk.bold("KPI: ") +
      chalk.white(
        `load=$${(loadAmount / 100).toFixed(2)}  ` +
          `ops=$${(spentAfter / 100).toFixed(2)}  ` +
          `margin_after_release=${marginAfter.toFixed(2)}%  ` +
          `platform_margin=$${(marginEarn / 100).toFixed(2)}  ` +
          `turns=${turns}  ` +
          `retries=${retries}  ` +
          `injection_blocks=${injectionBlocks}  ` +
          `policy_denies=${policyDenies}  ` +
          `nemotron_ms=${totalNemotronMs}  ` +
          `hermes_ms=${hermesMs}  ` +
          `balance=$${(bal.available / 100).toFixed(2)}  ` +
          `policies_active=${policySet.policies.length}  ` +
          `winner=${winner.mc}@composite=${winner.composite}  ` +
          `hash_tip=${ledger.tipHash()?.slice(0, 12) ?? "none"}`,
      ),
  );
  console.log(chalk.bold("Ledger net (after release):") + " " + chalk.green(`+$${(netAfter / 100).toFixed(2)}`));
  console.log(
    chalk.dim(
      `entries=${ledger.count()}  payout-hold=7d (simulated)  bid_pre_scored=yes  blacklist=v2-set  log=.ledgers/waybill.ndjson  ` +
        `nemotron=${nemotron.mode}  hermes=${hermes.mode}  safety=${safety.mode}  stripe=${stripe.mode}  projects=${projects.mode}`,
    ),
  );
}

main().catch((err: unknown) => {
  console.error(chalk.red("\n✖ Fatal:"), err);
  process.exit(1);
});
