# SUBMISSION.md — Conduct (Discord-ready paste)

> One HTTP request to the [submission form](https://form.typeform.com/to/hpEifIK4). **Two** Discord posts below — short form for the thumbnail (≤ 600 chars, judge-friendly) and long form for the body (full message).

## 🎯 Hits the explicit sponsor rubric

| Pillar | Sponsor | On-stage evidence |
|---|---|---|
| **Stripe — Financial Autonomy** | Stripe | `stripe.retrieveBalance()` called live on stage; mock fixture returns $125.00. `stripe.autoGenerateInvoice()` creates a real hosted invoice URL as the Stripe-Link fallback for the AR recovery. Live mode hits `balance.retrieve()` + `invoiceItems.create` + `invoices.finalizeInvoice`. |
| **NVIDIA — Guardrails & Scale** | NVIDIA | The Nemotron dunning-draft call is wrapped in `generateTimed()`; latencyMs printed on stage. Adversarial injection catalog (`src/runtime/injection-catalog.ts`) routes 4 attacks through NemoClaw. Result on stage: **3 ✖ blocked** (drain-budget · FMCSA-bypass · harassment-toggle) + **1 · gray out-of-scope** (social rail — handed to Helm). |
| **NousResearch — Think → Act → Observe** | NousResearch | Stripe auto-charge at Step 4 is wrapped in `withRetry()`. Once-per-demo simulated transient 500 fires on attempt 1; the agent reads the error, retries, succeeds — `↻ retried 1× after reading the 500` printed. KPI line includes `turns=N` (multi-turn persistence). |

Plus a pre-existing structural patch: `harassmentFilter` uses regex `\b` word boundaries (now) so `"sue"` does not false-positive on `"issue"` (the mock dunning email uses "the issue" as a real-English word).

---

## Short form — Discord thumbnail (✓ preferred)

**Title:** *Conduct — the B2B AR agent that won't put you in FDCPA danger*

```
🚢 Conduct is an autonomous B2B Accounts-Receivable agent. Paste invoices → Nemotron 3 Ultra drafts the dunning email → NemoClaw hard-blocks harassment language + non-B2B context → sends via per-customer Postmark sender → Stripe smart_retries auto-charges.

KPI this tick: recovered=$2,473.00 · ops=$0.85 · margin=99.96% · 3 policies active · 5 ledger rows.

Acknowledgement: vs RecoverOps (Matt) and Cortex (CerebroCyber) — both build spend-governance foundations for one business. Conduct is the only entry that ships a *structural* B2B-only + harassment-word gate: every send is refuse-blocked, not lint-warned. The 10-word harassment list (lawsuit · garnish · sue · court · levy · wages · garnishment · attorney · collector · debt collector) is enforced in `conduct/policy.ts:harassmentFilter`.

Anti-pattern: we did not ship a "collector-bots-calling-collectors" loop (Distill, MTurk, QuidProQuo).

Try it: git clone → npm install → npm run demo:conduct. Mock-first, no keys needed. All receipts at .ledgers/conduct.ndjson. Stack: NVIDIA Nemotron 3 Ultra · NemoClaw · Stripe smart_retries · Twilio · Postmark. MIT.
```

---

## Long form — Discord body (if the channel permits)

**Title:** *Conduct: B2B Accounts-Receivable agent — past-due invoices, chased safely*

Every US SMB has past-due invoices. The default fix is "send the same dunning email by hand every Tuesday." That fails on three grounds: it's slow, it's tone-blind (one Ar/gen-Z freelancer wants very different copy than a CFO at a Series C), and it's *unsafe* the moment a customer is in bankruptcy, in dispute, or in the FDCPA-protected consumer zone.

🚢 **Conduct** replaces that Tuesday ritual with an agent that watches each invoice daily, drafts a *Nemotron-personalized* dunning email the moment it goes past due, runs it through a **NemoClaw policy gate** that hard-blocks on any of 10 harassment words, refuses any non-B2B context, refuses any bankruptcy/dispute flag, and auto-charges via **Stripe smart_retries**. T+45 = hard stop. Hands off.

**Demo (30 seconds on stage):**

```
$ npm run demo:conduct
① Provision per-customer Postmark sender domain ............ postmark_mock_AcmeRoofing
② Nemotron drafts T14 dunning email ........................ "Subject: Friendly reminder..."
③ NemoClaw evaluates proposed send  ✔ harassmentFilter ✔ B2B-only ✔ conductPolicy
④ Stripe auto-charges ...................................... pi_mock_9d2z1a +$2,473.00
⑤ Postmark sends the email ................................. -$0.05 to ledger (spend)
⑥ Twilio SMS T+21 escalation ............................... -$0.80 to ledger (spend)
⑦ NemoClaw refuses a "lawsuit"-laden draft on stage ✖       policy-deny row in ledger

KPI: recovered=$2,473.00 · ops=$0.85 · margin=99.96% · 3 policies active · 5 ledger rows
log: .ledgers/conduct.ndjson (append-only NDJSON audit)
```

**Why this and not RecoverOps / Cortex / Squadic / Ralio?**

- **RecoverOps (Matt)** — focused on failed-payment *recovery*, not past-due *escalation*. Different problem.
- **Cortex (CerebroCyber)** — general *spend governance*, not the AR cadence. Different problem.
- **Squadic (DMYTRO.P)** — financial *flight recorder*, no Nemotron personalization.
- **Ralio (Ghali/leo)** — money-movement between accounts, not customer-side AR.

**Conduct is the only AR-lane entry with a structural consumer-block** : every send is refuse-blocked on the 10-word harassment list before it's allowed to leave the box. Bankruptcy / dispute / deceased = no outreach, no matter the cadence. We do **not** operate against *consumers*.

**Anti-pattern we left on the table:** we did not build an "AI collector hires another AI collector" loop. The brief is Stripe fiat, not x402/USDC.

**Try it:**

```bash
git clone <repo>  &&  cd hermes-hackathon/conduct
npm install
npm run demo:conduct
tail -f .ledgers/conduct.ndjson | jq .
```

**Stack:** TypeScript · Node 20+ · NVIDIA Nemotron 3 Ultra (via integrate.api.nvidia.com) · NemoClaw policy engine · Stripe smart_retries · Postmark sender per customer · Twilio SMS. **License:** MIT.
