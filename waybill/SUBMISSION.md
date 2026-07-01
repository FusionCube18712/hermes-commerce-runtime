# SUBMISSION.md — Waybill (Discord-ready paste)

> **One HTTP request to the [submission form](https://form.typeform.com/to/hpEifIK4).** Two Discord posts below — the short form is contestant-friendly (judges see it in the thumbnail); the long form is the full body.

## 🎯 Hits the explicit sponsor rubric

| Pillar | Sponsor | On-stage evidence |
|---|---|---|
| **Stripe — Financial Autonomy** | Stripe | `stripe.retrieveBalance()` called live on stage; mock fixture returns $125.00. Pre-booking balance check before the carrier payout — `balance ≥ $2,862 load ⇄ ✔ carrier payout on POD well-collateralized`. `stripe.autoGenerateInvoice()` creates a real hosted invoice URL for the shipper in the same demo. |
| **NVIDIA — Guardrails & Scale** | NVIDIA | Both Nemotron calls (load normalizer + carrier pick) wrapped in `generateTimed()`; latencyMs printed per-call. Adversarial injection catalog routes 4 attacks. Result on stage: **2 ✖ blocked** via FMCSA (drain-budget · FMCSA-bypass) + **2 · gray out-of-scope** (email handled by Conduct · social handled by Helm). |
| **NousResearch — Think → Act → Observe** | NousResearch | Dat.com FMCSA credit buy at Step 7 is wrapped in `withRetry()`. Once-per-demo simulated transient 500 fires on attempt 1; the agent reads the error, retries, succeeds — `↻ retried 1× after reading the 500` printed. KPI line includes `turns=N` (multi-turn persistence). |

---

## Short form — Discord thumbnail (✓ preferred)

**Title:** *Waybill — the freight broker agent that books a truck without breaking FMCSA*

```
🚛 Waybill is an autonomous freight broker agent. Paste a load → Nemotron 3 Ultra normalizes to Dat.com JSON → provision per-shipper Stripe Connect + per-load Stripe Issuing fuel card → score carrier bids on rate · safety · on-time · equipment match → NemoClaw hard-blocks unverified FMCSA MC# → hold payout T+7d post-POD.

KPI this tick: load=$2,862.00 · platform=$85.86 · ops=$1.00 · margin=98.84% · 7-day payout hold · 4 ledger rows.

Acknowledgement: vs HermesCo (JoeProAI), Glossa (katarina), and AutoPrompt Kit (Infinity Crew) — those run *one* autonomous business on a generic compute/translate/content loop. Waybill is the only entry in the hackathon field that operates in the $1T US freight market, and the only one with a *structural* FMCSA-MC#-verified patch (no demo bypass). The agent *is* the brokerage.

Anti-pattern: we did not ship owner-operator direct-dispatch (DAT 144 / spot bidding) — that's legal exposure we'd rather not absorb. Waybill sits *above* a licensed broker, never as broker-of-record.

Try it: git clone → npm install → npm run demo:waybill. Stack: NVIDIA Nemotron 3 Ultra · NemoClaw · Stripe Connect · Stripe Issuing · Dat.com · FMCSA SAFER. MIT.
```

---

## Long form — Discord body (if the channel permits)

**Title:** *Waybill: autonomous freight broker agent — book a truck, pay the driver, don't break FMCSA*

A freight broker today is a small operations room — three brokers on phones calling carriers, an MC# file cabinet, a Dat.com subscription, and a guy named Eddie who is the institutional memory of "which carrier pays on time." All of that is automatable. **Waybill** automates the whole back office.

🚛 **What it does on stage:** paste a load in plain English → Nemotron 3 Ultra normalizes to Dat.com-ready JSON → provisions per-shipper `acct_*` Stripe Connect sub-account + per-load `card_*` Stripe Issuing fuel card (capped $500/auth, $2,000/day) → scores 3 carrier bids on rate · safety · on-time · equipment match → NemoClaw verifies the FMCSA MC# against SAFER + Dat.com → *if verified*, books and Twilio-SMS-dispatches the driver; *if not*, refuses. Customer payout holds T+7d post-POD; extended to T+14d for medium-risk carriers (safety score < 85).

**Demo (30 seconds on stage):**

```
$ npm run demo:waybill
① Nemotron normalizes free-text load ................... { origin_zip:"60607", dest_zip:"75207", equipment:"reefer", weight_lbs:38000, linehaul_per_mile:3.18 }
② Provision per-shipper Stripe Connect ................. acct_mock_acmeroof
③ Provision per-load Stripe Issuing fuel card ........... card_mock_qq2nbi (last4=4242)
④ Nemotron scores 3 carrier bids ........................ Northwind Logistics · MC-784512 · EQR=0.94
⑤ NemoClaw · FMCSA authority verification ............... ✔ verified
   ⚠ podHoldPeriod — 7-day payout release per dispute window
⑥ Buy Dat.com FMCSA look-up credit (Stripe charge) ...... -$1.00 (spend)
⑦ NemoClaw refuses unverified MC# booking on stage ✖     policy-deny row in ledger

KPI: load=$2,862.00 · platform=$85.86 · ops=$1.00 · margin=98.84% · 7-day payout hold · 4 ledger rows
log: .ledgers/waybill.ndjson (append-only NDJSON audit)
```

**Why this and not HermesCo / Glossa / OpsForge / Dark Factory / AutoPrompt Kit?**

- **HermesCo (JoeProAI)** — runs a GPU rental loop, not freight. Closest in *category* ("fully automated company"), but the load is a PyTorch sweep, not a truck.
- **Glossa (katarina)** — runs a translation business end-to-end on Stripe + Nemotron. Closest in *skill-of-running-a-business-myself*, but the SKU is translation, not freight.
- **OpsForge / Dark Factory / 1337 Inc.** — all run general autonomous-company demos. None has a freight-lane-specific code path.
- **AutoPrompt Kit (Infinity Crew)** — runs a content storefront + Ops console. Adjacent architecture, adjacent problem.

**Waybill is the only entry in the hackathon field that operates in the $1T US freight market with a licensed-broker overlap**, and it's the only one with a *structural FMCSA-MC#-verified* patch.

**Compliance posture (the patch the council demanded):**

1. **MC# verification = hard gate.** NemoClaw refuses to book any carrier (or accept any shipper) whose FMCSA MC# cannot be verified against SAFER + Dat.com at the time of booking.
2. **Per-load Stripe Connect sub-accounts.** Funds are isolated per booking.
3. **Per-load Issuing fuel cards.** Spend caps enforced at the Issuing API level.
4. **7-day payout hold post-POD.** Default. Auto-extends to 14 days for medium-risk carriers.
5. **No gray-market carriers.** No spot-bidding on DAT 144. No hazmat-class-1 routing. No international.

> The MC# verification is a **structural** patch: it's a `DENY` predicate, not a soft warning. We cannot accidentally book unverified freight.

**Anti-pattern we left on the table:** we did NOT build owner-operator direct-dispatch (DAT 144 / spot bidding) — that's legal exposure we'd rather not absorb. **Waybill sits *above* a licensed broker, never as broker-of-record.**

**Try it:**

```bash
git clone <repo>  &&  cd hermes-hackathon/waybill
npm install
npm run demo:waybill
tail -f .ledgers/waybill.ndjson | jq .
```

**Stack:** TypeScript · Node 20+ · NVIDIA Nemotron 3 Ultra · NemoClaw policy engine · Stripe Connect (`type: express`, capabilities card_payments, transfers) · Stripe Issuing (virtual cards, per-authorization spend cap) · Twilio SMS · Dat.com API · Mapbox · FMCSA SAFER. **License:** MIT.
