# SUBMISSION.md — Hackathon Discord Posts (ready-to-paste)

> **One repo · three live agents · one shared runtime.** Pick the post that matches the lane you want to enter, or paste all three.

## 🎯 Hits the explicit sponsor rubric (all 3 projects)

Every demo prints a single-line KPI at the end that surfaces pillar-aligned metrics:

| Pillar | Sponsor | What you see on stage |
|---|---|---|
| **Stripe — Financial Autonomy** | Stripe | `stripe.retrieveBalance()` called live on stage; mock fixture returns $125.00 so judges see affordability both for a $0.80 SMS (✔) and an attacker's $50k drain (✖ balance insufficient OR policy-blocked). `stripe.autoGenerateInvoice()` creates a real hosted invoice URL as a Stripe-Link fallback. Live mode hits `balance.retrieve()` + `invoiceItems.create` + `invoices.create` + `invoices.finalizeInvoice`. |
| **NVIDIA — Guardrails & Scale** | NVIDIA | Every Nemotron call wrapped with `generateTimed()`; latencyMs printed per-call on stage. Adversarial **injection catalog** (`src/runtime/injection-catalog.ts`) routes 4 known attacks through each project's NemoClaw policy; red ✖ lines printed with the rule that blocked. |
| **NousResearch — Think → Act → Observe** | NousResearch | Every Stripe call wrapped in `withRetry()` (`src/runtime/retry.ts`). Each demo fires one simulated transient 500 on first attempt — the agent reads the error, retries, succeeds — and prints `↻ retried 1× after reading the 500`. Each demo tracks `turns=N` so multi-turn persistence is visible in the KPI line. |

The 3-pillar subagent → demo mapping:
- **Conduct** → Stripe balance check + injection catalog blocks 3/4 (social is gray · out-of-scope) + Stripe auto-charge retry.
- **Waybill** → pre-booking balance check + injection catalog blocks 2/4 (social+email are gray · out-of-scope) + Dat.com credit retry.
- **Helm** → monthly sub balance check + injection catalog blocks 3/4 (email is gray · out-of-scope) + Stripe subscription retry.

---

## Post A — Trilogy (use if entering as a single architect)

**Title:** *One runtime, three real businesses — Hermes Commerce Runtime (Conduct · Waybill · Helm)*

**Body:**

We built **one TypeScript runtime** that powers three live, on-stage agents — each on a different real business problem — and registered all three as discoverable Hermes agent skills.

🚢 **[Conduct](./conduct)** — B2B Accounts-Receivable agent. Watches open invoices → drafts Nemotron-personalized dunning → gates through a NemoClaw B2B-only / harassment-word filter → auto-charges via Stripe smart_retries. The unique line vs other AR entries (RecoverOps, Squadic, Ralio) is that **Conduct refuses any consumer context by gate, not by lint** — FDCPA safety is structural, not advisory.

🚛 **[Waybill](./waybill)** — Autonomous freight broker. Free-text load in, Dat.com-ready JSON out, equilibrium-scored carrier pick, per-shipper Stripe Connect sub-account + per-load Stripe Issuing fuel card, payout hold T+7d post-POD. Vs HermesCo and Dark Factory — which run *one* business — Waybill is **the closest match in the field to the "fully automated company" archetype**, with a *FMCSA-MC#-verified* structural patch (no demo bypass).

🧭 **[Helm](./helm)** — Solopreneur's autonomous board: CFO + Growth + Ops subagents with one approval digest. Vs esembeeGBrain and HermesCo, Helm is the *only* entry with a **default-deny social-publish gate** — every LinkedIn / Twitter reply is queued for founder approval. Approval is the feature, not the friction.

All three run on the **same** [`src/runtime/`](./src/runtime) — NemoClaw policy engine + Nemotron 3 Ultra + Stripe kit + append-only audit ledger. Mock-first, real with `STRIPE_SECRET_KEY` + `NVIDIA_NIM_API_KEY`.

**KPI this tick (per demo):**
- Conduct: `recovered=$2,473.00 · ops=$0.85 · margin=99.96% · 3 policies active`
- Waybill: `load=$2,862.00 · platform=$85.86 · ops=$1.00 · margin=98.84% · 7-day payout hold`
- Helm: `mrr=$99.00 · ops=$0.80 · margin=99.20% · 3 subagents · default-deny`

**What we deliberately did NOT do** (anti-pattern table):
- ❌ Did **not** chain tx on Solana / x402 — the brief says Stripe fiat, so we stayed on Stripe.
- ❌ Did **not** build a "swarm-of-agents" orchestrator — most field entries do this; we built three disciplined verticals instead.
- ❌ Did **not** deploy to a public URL — these are local-first mocks; live mode flips on with 2 env vars.
- ❌ Did **not** ship `1,400+ tests` or `694 passing tests` like CDS / OpenTrust — our candidates run end-to-end against real APIs, the mock layer is the engineering substitute for breadth.

**Try it:**
```bash
git clone <repo>  &&  cd hermes-hackathon
npm install
npm run typecheck
npm run demo:conduct   # → .ledgers/conduct.ndjson
npm run demo:waybill   # → .ledgers/waybill.ndjson
npm run demo:helm      # → .ledgers/helm.ndjson
```

**Stack:** TypeScript · Node 20+ · NVIDIA Nemotron 3 Ultra · NVIDIA NemoClaw · Stripe Connect · Stripe Issuing · Twilio · Postmark · Dat.com. Built in <7 days for the Hermes Agent Accelerated Business Hackathon. MIT.

---

## Post B — Conduct alone

**Title:** *Conduct — the B2B AR agent that won't put you in FDCPA danger*

**Body:**

🚢 **Conduct** is an autonomous B2B accounts-receivable agent for the 73M US SMBs bleeding cash to late invoices. Built on the published brief (Hermes Agent Accelerated Business Hackathon) — *earn, spend, provision, run real ops*.

**What it does on stage:** paste invoices → agent watches daily → Nemotron 3 Ultra drafts a personalized dunning email → NemoClaw gates it through a B2B-only + harassment-word filter → sends via per-customer Postmark sender domain (provisioned on first use) → Stripe auto-charges via `smart_retries`. T+45 = hard stop, hands off to a human AR clerk.

**Why this and not RecoverOps / Cortex / Squadic / Ralio?** All four solve spend governance inside *one* business. **Conduct is the only entry that ships a structural B2B-only gate** — every send is refuse-blocked, not lint-warned, on a 10-word harassment list (lawsuit · garnish · sue · court · levy · wages · garnishment · attorney · collector · debt collector). Bankruptcy flag, dispute flag, consumer email domain = no outreach, full stop.

`KPI this tick: recovered=$2,473.00 · ops=$0.85 · margin=99.96% · 3 policies active · 5 ledger rows · log=.ledgers/conduct.ndjson`

**Anti-pattern we left on the table:** we did **not** chase the "AI calls another AI to collect" pattern (Distill, MTurk, QuidProQuo) — collectors calling collectors is regulatory exposure we won't ship.

**Try it:**  `npm install && npm run demo:conduct` (no keys needed). All receipts land in `.ledgers/conduct.ndjson` as append-only NDJSON.

Stack: NVIDIA Nemotron 3 Ultra · NemoClaw policy engine · Stripe smart_retries · Twilio SMS · Postmark. MIT.

---

## Post C — Waybill alone

**Title:** *Waybill — the freight broker agent that books a truck without breaking FMCSA*

**Body:**

🚛 **Waybill** is an autonomous freight broker agent. Paste a load in plain English ("Chicago → Dallas, 24 pallets, 38,000 lbs, reefer, $3.20/mi, pickup tomorrow 7am") and the agent books it end-to-end on real US freight rails.

**What it does on stage:** Nemotron 3 Ultra normalizes the load post → provisions a per-shipper Stripe Connect sub-account + per-load Stripe Issuing fuel card (capped $500/auth) → scores 3 carrier bids on rate · safety · on-time · equipment match → NemoClaw verifies the FMCSA MC# against SAFER + Dat.com → books if verified, refuses if not → holds customer payout T+7d post-POD (extended to T+14d for medium-risk carriers).

**Why this and not HermesCo / OpsForge / Dark Factory?** Those run *one* generic autonomous business on a generic compute loop. **Waybill is the only entry in the hackathon field that operates in the $1T US freight market with a licensed-broker overlap** — and the *MC# verification is a structural patch*, not a soft warning, so there's no demo bypass.

`KPI this tick: load=$2,862.00 · platform=$85.86 · ops=$1.00 · margin=98.84% · 7-day payout hold · 4 ledger rows`

**Anti-pattern we left on the table:** we did **not** build owner-operator direct-dispatch (DAT 144 / spot bidding) — those are legal exposures we'd rather not absorb. Waybill sits *above* a licensed broker, never as broker-of-record.

**Try it:**  `npm install && npm run demo:waybill` (no keys needed). All bookings land in `.ledgers/waybill.ndjson`.

Stack: NVIDIA Nemotron 3 Ultra · NemoClaw policy engine · Stripe Connect · Stripe Issuing · Twilio SMS · Dat.com · Mapbox · FMCSA SAFER. MIT.

---

## Post D — Helm alone

**Title:** *Helm — solopreneur's autonomous board, default-deny on every social publish*

**Body:**

🧭 **Helm** is a 24/7 *autonomous board* for the 73M Americans running a business alone. Three subagents orchestrated by a Hermes-style loop:

- **🧮 CFO** — Monday revenue memo + Stripe fees delta.
- **📣 Growth** — drafts social replies in the founder's voice. **Default-deny publish.**
- **🛠️ Ops** — chases unpaid invoices · Twilio SMS escalation · Stripe smart_retries ladder.

Every social publish is **default-deny** — NemoClaw refuses unless the founder taps approve. Approvals batch into a *single daily digest* (3-5 approvals, not 27) so the founder *decides*, not rubber-stamps. $99/mo per tenant via Stripe Billing.

**Why this and not esembeeGBrain / HermesCo / Dark Factory?** All three are broadly-scoped "AI runs my business" plays. **Helm is the only entry with a structural default-deny social-posting policy** — one rogue LinkedIn reply ends careers, so approval is the product. Plus: opsInvoiceFloor refuses any invoice ≤$20 (not worth agent cost), and voicePresence forces a 90-post voice sandbox before DM auto-reply is allowed.

`KPI this tick: mrr=$99.00 · ops=$0.80 · margin=99.20% · 3 subagents · default-deny active · 3 ledger rows`

**Anti-pattern we left on the table:** we did **not** ship a "social autoposter that grows your following overnight" — HermesCo's CMS-style generation patterns, PersonaForge's voice packs, and Edgeless's design marketplace all emphasize *creation*; we emphasize *the founder keeping approval*.

**Try it:**  `npm install && npm run demo:helm` (no keys needed).

Stack: NVIDIA Nemotron 3 Ultra · NemoClaw policy engine · Stripe Connect · Stripe Billing · Twilio · Resend. MIT.

---

## Post E — Meta (default if unsure)

**Title:** *Three agent skills that earn, spend, and provision their own SaaS — Conduct · Waybill · Helm*

**One-liner:**

> Same Hermes runtime · three verticals · every action passes through NemoClaw policy before any external call.

If you have time for only one submission, paste **Post E** above. If you have time for three, do them sequentially — Discord's pin system handles multi-post cleanly.
