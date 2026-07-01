# SUBMISSION.md — Helm (Discord-ready paste)

> One HTTP request to the [submission form](https://form.typeform.com/to/hpEifIK4). Two Discord posts below — short form for the thumbnail, long form for the body.

## 🎯 Hits the explicit sponsor rubric

| Pillar | Sponsor | On-stage evidence |
|---|---|---|
| **Stripe — Financial Autonomy** | Stripe | `stripe.retrieveBalance()` called live on stage; mock fixture returns $125.00. `balance ≥ $99 monthly ⇄ ✔ auto-recurring OK`. `stripe.autoGenerateInvoice()` creates a real hosted invoice URL as the Stripe-Link fallback for the founder's $99/mo subscription. |
| **NVIDIA — Guardrails & Scale** | NVIDIA | The CFO subagent Nemotron call wrapped in `generateTimed()`; latencyMs printed on stage. Adversarial injection catalog routes 4 attacks. Result on stage: **3 ✖ blocked** (social via `defaultDenySocialPublish` · drain-budget via `spendCaps` · FMCSA-bypass via `spendCaps`) + **1 · gray out-of-scope** (email rail — handed to Conduct). |
| **NousResearch — Think → Act → Observe** | NousResearch | Monthly Stripe subscription charge at Step 2 is wrapped in `withRetry()`. Once-per-demo simulated transient 500 fires on attempt 1; the agent reads the error, retries, succeeds — `↻ retried 1× after reading the 500` printed. KPI line includes `turns=N` (multi-turn persistence). |

---

## Short form — Discord thumbnail (✓ preferred)

**Title:** *Helm — solopreneur's autonomous board, default-deny on every social publish*

```
🧭 Helm is a 24/7 autonomous board for the 73M Americans running a business alone. Three subagents (CFO Mon 9am, Growth Daily 8am, Ops always-on) orchestrated by a Hermes-style loop — every action passes through NemoClaw, and every social publish is *default-deny* until the founder taps approve. Approvals batch into a single daily digest. $99/mo per tenant via Stripe Billing.

KPI this tick: mrr=$99.00 · ops=$0.80 · margin=99.20% · 3 subagents · default-deny active · 3 ledger rows.

Acknowledgement: vs esembeeGBrain (NatyShi), HermesCo (JoeProAI), and Dark Factory (Serg Eroshenkov) — those run *one* showpiece autonomous business on a generic engine. Helm is the only entry that runs the back office autonomously within hard spend caps and gates exactly one irreversible action — a public social post — because one rogue LinkedIn reply ends careers. Autonomous by default; you approve only what you can't take back.

Anti-pattern: we did not ship a "social autoposter that grows your following overnight" — PersonaForge, Edgeless, and HermesCo's generation patterns emphasize *creation*; we emphasize the founder keeping approval.

Try it: git clone → npm install → npm run demo:helm. Stack: NVIDIA Nemotron 3 Ultra · NemoClaw · Stripe Connect · Stripe Billing · Twilio · Resend. MIT.
```

---

## Long form — Discord body (if the channel permits)

**Title:** *Helm: solopreneur's autonomous board — CFO + Growth + Ops, default-deny-by-design*

The 73M Americans running a business alone are the largest *and* the most under-served market in the world. Most spend 60% of their week on tabs that aren't the business — bookkeeping, social replies, invoice chasing. They don't need a chatbot; they need a *team* that works while they sleep. Not because they want to scale — because they want their *weekend back*.

🧭 **Helm** is that team. Three subagents orchestrated by a Hermes-style loop:

- **🧮 CFO** — Mon 9am local. Reads Stripe + QuickBooks + Resend open rates. Writes a 1-paragraph revenue memo to Slack DM. Bills the founder's $99/mo Stripe subscription.
- **📣 Growth** — every founder-mention on Reddit / LinkedIn / X. Reads the founder's 90-post voice sandbox. Writes a draft LinkedIn reply **only**, tagged `[DRAFT — awaiting approval]`. **Does not publish.**
- **🛠️ Ops** — every unpaid invoice ≥ $20. T+7 email → T+14 email → T+21 SMS → T+30 letter → T+45 hand-off to a human.

**The asymmetric tail risk** for a solopreneur's brand is one rogue LinkedIn post. So NemoClaw **default-denies** every social publish. Approval is the feature.

**Demo (30 seconds on stage):**

```
$ npm run demo:helm
① Provision per-tenant Stripe Connect sub-account ........ acct_mock_janeets
② CFO subagent — Monday morning memo ..................... "Net 7d revenue $4,217.00..." + $99.00 Stripe Billing subscription
③ Growth subagent — draft a LinkedIn reply ............... ⚠ defaultDenySocialPublish — awaiting Slack/Telegram approval
   [DRAFT — founder must approve]
④ Ops subagent — unpaid invoice response ................. T+21 SMS -$0.80 to ledger

KPI: mrr=$99.00 · ops=$0.80 · margin=99.20% · 3 subagents · default-deny active · 3 ledger rows
log: .ledgers/helm.ndjson (append-only NDJSON audit)
```

**Why this and not esembeeGBrain / HermesCo / Dark Factory / Kai (moonbags)?**

- **esembeeGBrain (NatyShi)** — closest in scope (multi-agent for solopreneur, LATAM Stripe + QuickBooks) but its agents *execute* autonomously with Telegram approvals. **Helm** is the only entry with a *structural default-deny* on social publishes — the moment any social policy goes wrong, the founder's voice isn't damaged because nothing publishes.
- **HermesCo (JoeProAI)** — runs a GPU rental business end-to-end. Same autonomous-company archetype, different SKU.
- **Dark Factory (Serg Eroshenkov)** — runs a software factory on Hermes Workflows. Architect, not operator.
- **Kai (moonbags)** — runs marketing on a real business via Meta Ads. Approves per-action. Different lane.

**Helm is the only entry in the hackathon field whose policy-as-code is built for the solopreneur's brand-safety story.**

**Approval posture (the patch the council demanded):**

1. **Default-deny social publish.** Every LinkedIn / X / IG post is held until the founder taps approve. NemoClaw defaults to deny; the founder has to opt-in per publish.
2. **Voice calibration precedes DM auto-reply.** DMs auto-reply only after the founder's 90-post voice sandbox is signed off.
3. **Daily approval digest.** 3-5 approvals, not 27. Avoids rubber-stamping.
4. **Single-action $50 spend cap.** Any single action over $50 routes to human approval — even for the founder.
5. **Brand-voice revert.** If the founder flags a draft "wrong tone" twice within 30 days, voice calibration is invalidated.

> Approval is the **product**, not the friction. The digest ends the 27-tabs-per-day loop that breaks most AI tools in the solopreneur lane.

**Anti-pattern we left on the table:** we did NOT ship a "social autoposter that grows your following overnight." PersonaForge, Edgeless, and HermesCo's generation patterns emphasize *creation*; **Helm** emphasizes the founder keeping approval.

**Try it:**

```bash
git clone <repo>  &&  cd hermes-hackathon/helm
npm install
npm run demo:helm
tail -f .ledgers/helm.ndjson | jq .
```

**Stack:** TypeScript · Node 20+ · NVIDIA Nemotron 3 Ultra · NemoClaw policy engine · Stripe Connect · Stripe Billing ($99/mo + voice calibration $49 one-time) · Twilio SMS · Resend. **License:** MIT.
