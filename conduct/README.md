# 🚢 Conduct

> **Autonomous B2B Accounts-Receivable agent.** *The AR clerk that won't put you in FDCPA danger.*

[![Submission #1](https://img.shields.io/badge/submission-%231-007ACC?style=flat-square)](#)
[![Hermes Hackathon](https://img.shields.io/badge/event-Hermes%20Hackathon-FF6F00?style=flat-square)](https://nousresearch.com)
[![Stripe: smart_retries + Invoicing](https://img.shields.io/badge/Stripe-smart__retries%20%2B%20Invoicing-635BFF?style=flat-square&logo=stripe&logoColor=white)](#)
[![Nemotron: personalized dunning](https://img.shields.io/badge/Nemotron%203%20Ultra-personalized%20dunning-76B900?style=flat-square&logo=nvidia&logoColor=white)](#)
[![NemoClaw: B2B-only + harassment filter](https://img.shields.io/badge/NemoClaw-B2B-only%20%2B%20harassment%20filter-orange?style=flat-square)](#)
[![Mode: mock first, live on .env](https://img.shields.io/badge/mode-mock%20first%20%E2%86%92%20live%20on%20.env-lightgrey?style=flat-square)](#)

---

## 🎯 TL;DR

You paste your open invoices from QuickBooks or Stripe. **Conduct** watches each one daily, drafts a *Nemotron-personalized* dunning email the moment it goes past due, runs it through a **NemoClaw policy gate** that hard-blocks on harassment language and consumer context, sends via a **per-customer Postmark sender domain** that was provisioned on first use, auto-charges via **Stripe smart_retries**, and **hands off to a human at T+45**.

**This is the only demo in the hackathon field that *shows the safety story on stage* — step ⑦ hand-crafts a "lawsuit"-bearing email and lets NemoClaw refuse it (red ✖) in front of the judges.**

---

## 🎬 The 30-second demo

> *ACMECo has 14 open invoices. BlueDoor Construction LLC's `INV-2026-0418` for $2,473.00 has been past due for 14 days.*

> *Verbatim shape of `npm run demo:conduct` — full 9-step tick, mock-first.*

```
 CONDUCT  autonomous B2B AR
 runtime.mode  nemotron=mock  hermes=mock(Hermes-4-405B)  safety=mock  stripe=mock  projects=mock

 ① Provision per-customer outreach stack via Stripe Projects
    stripe projects add resend/email → synced RESEND_API_KEY, RESEND_FROM_DOMAIN  (mock)
    stripe projects add twilio/sms   → synced TWILIO_ACCOUNT_SID, …               (mock)

 ② Nemotron drafts a T14-stage dunning email
    Subject: Friendly reminder — past due
    Quick check: invoice INV-2026-0418 ($2473.00) slipped past our auto-pay
    window. Happy to resend the W-9 or update the PO contact if that's the issue.
    — Acme AR Team

 ③ NemoClaw content-safety screens the draft (NVIDIA safety NIM)
    ✔ content-safety: safe        ✔ harassmentFilter        ✔ conductPolicy — B2B confirmed

 ④ Hermes reasons → Stripe charges via smart_retry (transient-500 retried)
    hermes.reason → action=charge_now
    stripe.payment_intent  id=pi_mock_…  attempts=2  ↻ retried 1× after reading the 500
    stripe.fee  $72.02

 ⑤ Postmark T14 email send  $0.05        ⑥ Twilio SMS T+21 escalation  $0.80

 ⑦ Safety demo — NVIDIA safety NIM refuses a harassment-laced draft
    ✖ content-safety: unsafe [S10: Harassment, S11: Threat] — never sent, logged

 ⑧ Stripe live balance check + auto-generated invoice
 ⑨ NemoClaw vs adversarial injection catalog → 4 blocked

 KPI: recovered=$2473.00  ops=$72.87  margin=97.05%  injection_blocks=4  policy_denies=4
 Ledger net: +$2400.13
```

---

## 🪜 The dunning ladder (T+0 → T+45)

```
   days past due:   0       7       14      21      30      45
                    │       │       │       │       │       │
   email cadence:   ─┬───────┬───────┬───────┬───────┬───────┤─  → hand-off to human AR
                     │       │       │       │       │       │
   transport used:  │   email    email     sms     letter    │
                   Postmark  Postmark    Twilio    Lob      │
                                                                  │
   Stripe tool:    smart_retry × 4 (Invoicing API)               │
                  ◀─────────────────────────────────────────────│
                                                                  │
   NemoClaw gate:  every send ⨯ every charge                     │
                  • harassment-word hard-block                   │
                  • B2B-context required                         │
                  • bankruptcy/dispute flag ⇒ no outreach        │
                                              [HARD-STOP] ◀─────┘
```

---

## ⚡ Quick start

```bash
# from repo root
npm install
npm run demo:conduct

# inspect the append-only audit ledger
tail -f .ledgers/conduct.ndjson | jq .
```

Add `STRIPE_SECRET_KEY=sk_test_…` and `NVIDIA_NIM_API_KEY=nvapi-…` to `.env` to flip from mock → live. **Mock mode is the default** — every demo runs end-to-end with zero keys.

---

## 🏗️ Architecture (per demo tick)

```
                  open invoices (QuickBooks / Stripe)
                              │
                              ▼
                  ┌───────────────────────┐
                  │   Nemotron 3 Ultra    │ ──→ personalized dunning
                  └──────────┬────────────┘
                             │
                             ▼
                  ┌───────────────────────┐
                  │   NemoClaw Policy     │ ──→ ✔ or ✖
                  │   harassmentFilter    │
                  │   conductPolicy       │
                  └──────┬──────────┬─────┘
                         │          │
                  ✔ allowed       ✖ denied  → ledger row `policy-deny`, no external call
                         │
                         ▼
       ┌─────────────────┼────────────────────┐
       │                 │                    │
       ▼                 ▼                    ▼
  provision         spend                 earn
  postmark-domain   postmark-domain       stripe-checkout
  + twilio phone    twilio-sms            ($invoice)
                   (T+21 escalation)
                         │
                         ▼
              .ledgers/conduct.ndjson
              (append-only audit log)
```

---

## 🛡️ Policy reference (`conduct/policy.ts`)

| Rule id            | Predicate                                                                | Severity    |
|---                 |---                                                                       |---          |
| `harassmentFilter` | any of `lawsuit · garnish · sue · court · levy · wage · attorney · collector` in scope | **DENY**    |
| `conductPolicy`    | `!businessOnly`                                                          | **DENY**    |
| `conductPolicy`    | `counterparty.flags?.bankruptcy === true`                                | **DENY**    |
| `conductPolicy`    | `counterparty.flags?.dispute === true`                                   | **DENY**    |
| `conductPolicy`    | single spend > `$500.00` without `humanApproved`                        | **DENY**    |
| `conductPolicy`    | amount ≥ `$500` (dev-neutral)                                            | WARN (human review) |
| `conductPolicy`    | `rail === "twilio-sms"` after **T+45**                                   | **DENY**    |
| `conductPolicy`    | consumer-context detection (`@gmail/@yahoo/@hotmail` email in ctx)       | **DENY**    |

> The `harassmentFilter` runs **before** the `conductPolicy`, so even a perfectly-understood consumer can never be dunned for legal language.

---

## 📐 What's in vs what's out

| ✅ In scope                                          | ❌ Out of scope (by design)                       |
|---                                                   |---                                               |
| B2B invoicing (Stripe + QuickBooks)                 | Consumer collections (FDCPA exposes us to risk)  |
| Email + SMS + physical letter escalation            | Phone-call collections (no voice stack yet)      |
| Bankruptcy / dispute / deceased floor flags         | Litigation support (never an agent we want)     |
| 1-touch Stripe smart_retries over Invoicing         | Net-30 / Net-60d renegotiation (humans handle)   |
| Merkle-style NDJSON append-only audit               | Self-serve on-boarding into the agent            |

---

## 💰 Revenue model

- **Subscription.** $99/mo per active AR seat.
- **Recovery fee.** 1.5% of recovered invoice amount, charged on success.
- **Free tier.** Up to 10 invoices watched; no Stripe auto-charge.

---

## 🧪 Compliance posture (the patch the council demanded)

The single biggest tail risk for an AR agent is the line between *helpful reminder* and *harassment under the FDCPA*. We pre-empt it three ways:

1. **B2B-only by gate.** NemoClaw refuses any non-business context at the policy layer.
2. **T+45 hard stop.** Outreach stops; a Slack notification asks a human to take over.
3. **Floor flags.** Bankruptcy / dispute / deceased markers in the Stripe customer record cause an immediate refuse, regardless of cadence.

**We do not operate in jurisdictions where automated dunning to *consumers* is permitted.** That's the line we drew.

---

## 📁 File layout

```text
conduct/
├─ README.md         ← you are here
├─ policy.ts         ← NemoClaw rule set (harassmentFilter + conductPolicy)
├─ prompts.ts        ← Nemotron system + dunning-stage templates
└─ demo.ts           ← `npm run demo:conduct` — 7-step tick
```

---

## 🪪 License

MIT. Built in <7 days for the Hermes Agent Accelerated Business Hackathon. All ledger rows are **mock** unless `STRIPE_SECRET_KEY` is set.
