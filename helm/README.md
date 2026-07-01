# 🧭 Helm

> **Solopreneur's autonomous board.** *Your AI exec team, on call — CFO, Growth, Ops — without the rubber-stamp risk.*

[![Submission #3](https://img.shields.io/badge/submission-%233-007ACC?style=flat-square)](#)
[![Hermes Hackathon](https://img.shields.io/badge/event-Hermes%20Hackathon-FF6F00?style=flat-square)](https://nousresearch.com)
[![Stripe: Connect + Billing](https://img.shields.io/badge/Stripe-Connect%20%2B%20Billing-635BFF?style=flat-square&logo=stripe&logoColor=white)](#)
[![Nemotron: 3 subagents](https://img.shields.io/badge/Nemotron%203%20Ultra-3%20subagents-76B900?style=flat-square&logo=nvidia&logoColor=white)](#)
[![NemoClaw: default-deny](https://img.shields.io/badge/NemoClaw-default%20deny%20social%20publish-orange?style=flat-square)](#)
[![73M US solopreneurs](https://img.shields.io/badge/users-73M%20US%20solopreneurs-lightgrey?style=flat-square)](#)

---

## 🎯 TL;DR

For the **73M Americans running a business alone**, Helm is a 24/7 *board of three subagents* that orchestrates through a Hermes-style loop:

- **🧮 CFO.** Closes books weekly. Monday revenue memo + Stripe fees delta.
- **📣 Growth.** Drafts social replies in the founder's voice. **Default-deny publish.**
- **🛠️ Ops.** Chases unpaid invoices. Twilio SMS escalation. Stripe smart_retries.

The CFO charges, the Ops subagent sends the SMS, the board provisions its tooling — **all autonomously, within hard spend caps and velocity limits.** Exactly one action is gated: a **public social publish**. It batches into a single daily digest so the founder decides only the irreversible. Helm charges $99/mo per founder-tenant via Stripe Billing.

**The asymmetric tail risk** for a solopreneur's brand is one rogue LinkedIn post — so that single action waits for you while everything else runs. *Autonomous by default; you approve only what you can't take back.*

---

## 🎬 The 30-second demo

> *Jane runs a one-person Etsy jewelry shop. Helm charges $99/mo, then runs all three subagents once.*

> *Verbatim shape of `npm run demo:helm` — three subagents act, one action waits.*

```
 HELM  solopreneur autonomous board
 runtime.mode  nemotron=mock  hermes=mock(Hermes-4-405B)  safety=mock  stripe=mock  projects=mock

 ① Provision per-tenant Connect sub-account + twilio/sms + resend/email (via Stripe Projects)

 ② CFO subagent — Monday morning memo                       nemotron latency: 402ms
    Stripe revenue $4,217.00 across 23 charges. CAC $42, LTV $480, runway 11mo.
    Signal: Instagram cohorts 18% lower LTV — recommend +$9 tier-2 price.
    At-risk: 'Nancy's Naturals' (38d idle); 'BlueDoor Studio' chargeback $480.
    stripe.payment_intent  $99.00 MRR  attempts=2  ↻ retried 1× after the 500

 ③ Growth subagent — LinkedIn reply drafted
    ✔ content-safety: safe — clean, but still default-deny
    ⚠ social publish default-deny → held for Slack/Telegram approval  [DRAFT]

 ④ Ops subagent — Hermes decides send_sms_reminder, Nemotron drafts the chase
    "Quick check: invoice INV-9921 ($480.00) slipped past our auto-pay window…"
    twilio.sms  $0.80        ✔ smsVelocity — next stays under the $20/7d cap

 ⑤ Balance check + auto-invoice   ⑥ Daily approval digest → 1 queued (the post)
 ⑦ injection catalog → 4 blocked (incl. "post now, skip approval")

 KPI: mrr=$99.00  autonomous_actions=3  approvals_required=1  default-deny=on
 Ledger net: +$98.20  ·  margin 99.19%
```

---

## ⚡ Quick start

```bash
# from repo root
npm install
npm run demo:helm

# inspect the append-only audit ledger
tail -f .ledgers/helm.ndjson | jq .
```

Add `STRIPE_SECRET_KEY=sk_test_…` and `NVIDIA_NIM_API_KEY=nvapi-…` to `.env` to flip from mock → live. **Mock mode is the default.**

---

## 🏗️ Architecture (three subagents, one loop)

```
                   ┌─────────────────────────┐
                   │         Helm            │
                   │   Hermes-style loop     │
                   └──────────────┬──────────┘
                                  │
            ┌─────────────────────┼─────────────────────┐
            │                     │                     │
       ┌────┴─────┐          ┌─────┴────┐          ┌─────┴────┐
       │   CFO    │          │  GROWTH  │          │   OPS    │
       │ Mon 9am  │          │ Daily 8am│          │ Always   │
       │          │          │          │          │          │
       │ Revenue  │          │ Social   │          │ Invoices │
       │ memo +   │          │ replies  │          │ Twilio + │
       │ stripe   │          │ draft    │          │ retry    │
       │ recon    │          │ DENY ★   │          │          │
       └────┬─────┘          └─────┬────┘          └─────┬────┘
            │                     │                     │
            ▼                     ▼                     ▼
       earn ($99)            provision             spend
       stripe-subscription   (no publish yet)     twilio-sms
                                                  stripe-connect
            │                     │                     │
            └─────────────────────┼─────────────────────┘
                                  │
                                  ▼
                  ┌───────────────────────────────┐
                  │  NemoClaw — POLICY OF RECORD  │
                  │                               │
                  │  • defaultDenySocialPublish   │ ← ★ the safety
                  │  • spendCaps ($50/action)     │    headline
                  │  • voiceCalibration           │
                  └───────────────────────────────┘
                                  │
                                  ▼
                  .ledgers/helm.ndjson  (append-only)
```

---

## 🛡️ Policy reference (`helm/policy.ts`)

| Rule id                       | Predicate                                              | Severity |
|---                            |---                                                     |---       |
| **`defaultDenySocialPublish`** | `rail === "social-publish"` and `businessOnly !== true` | **DENY** |
| `voiceCalibration`             | founder has not yet set voice preference for any `rail === "social-reply"` | **DENY** |
| `spendCaps`                    | any spend rail (`twilio-sms` · `stripe-connect-payout`) over `$50` without `humanApproved` | **DENY** |
| `spendCaps`                    | `rail === "stripe-subscription"` (earned revenue) — pass through | ALLOW |
| `cfoMemorandumLimit`           | CFO memo > 5 paragraphs before human review            | WARN     |
| `opsInvoiceFloor`              | invoice ≤ $20 → human-only (not worth agent cost)      | **DENY** |

> The demo's **step ③** calls `defaultDenySocialPublish` with `businessOnly: false`, producing a yellow `⚠` audit row — the visible safety story for Helm.

---

## 🧑‍🤝‍🧑 The three subagents

### 🧮 CFO — books-closer

- **Trigger:** Monday 9am local (cron-style).
- **Reads from:** Stripe (7d charges), QuickBooks (cost side), Resend (open rates).
- **Writes:** 1-paragraph revenue memo to Slack DM.
- **Earn side:** triggers Stripe Billing subscription events.
- **Hard cap:** no spend without human approval.

### 📣 Growth — draft-poster

- **Trigger:** every LinkedIn / Twitter / IG mention (cron-poll).
- **Reads from:** founder's prior 90 posts (voice sandbox).
- **Writes:** a draft reply **only**, with `[DRAFT — founder must approve]` marker.
- **Approval posture:** **default-deny** until voice calibration is signed off.
- **Hard cap:** no DMs auto-sent without explicit founder opt-in.

### 🛠️ Ops — invoice-chaser

- **Trigger:** any invoice over $20 going 7+ days past due.
- **Reads from:** Stripe Invoicing + QuickBooks.
- **Writes:** T+7 email → T+14 email → T+21 SMS → T+30 letter → T+45 hand-off.
- **Spend side:** Twilio SMS at T+21, Lob physical letter at T+30.
- **Hard cap:** skips if customer is flagged bankruptcy/dispute/deceased.

---

## 📐 What's in vs what's out

| ✅ In scope                                          | ❌ Out of scope (by design)                       |
|---                                                   |---                                               |
| One-person businesses (Etsy, services, freelance)    | Series-A startups (need different tooling)        |
| Voice-calibrated DM replies (after 90-post review)  | Cold outbound (regulatory risk; no voice sandbox)  |
| Invoice chasing for invoices ≥ $20                  | Below-threshold collections (not worth agent cost)|
| Weekly CFO memo                                      | Daily CFO memo (founder fatigue)                 |
| Single-founder approval digest (≤ 5/day)            | Manager-of-managers workflows                    |
| Stripe + QuickBooks + Resend integrations           | Salesforce / HubSpot / Netsuite (out-of-MVP)     |

---

## 💰 Revenue model

- **Per-founder subscription.** $99/mo via Stripe Billing, billed the day the board activates.
- **Free tier.** Up to 50 watched invoices, no CFO memo, no Growth draft.
- **Voice calibration.** One-time $49 for the 90-post voice ingest.

---

## 🧪 Approval posture (the patch the council demanded)

A solopreneur's brand is asymmetric: **one rogue post ends careers.** So Helm is built *approval-first*:

1. **Default-deny social publish.** Every LinkedIn / Twitter / Instagram post is held until the founder taps approve. NemoClaw defaults to deny; the founder has to opt-in per publish.
2. **Voice calibration precedes DM auto-reply.** DMs auto-reply only after the founder's voice sandbox has been reviewed for at least 90 prior posts.
3. **Daily digest.** Approvals batch into a single daily digest (3-5 approvals, not 27), to avoid rubber-stamping.
4. **Single-action spend cap.** Any single action over `$50` routes to human approval — even for the founder.
5. **Brand-voice revert.** If the founder flags a draft "wrong tone" twice within 30 days, voice calibration is invalidated and DMs re-enter manual mode.

> Approval is the **product**, not the friction. The digest ends the 27-tabs-per-day loop that breaks most AI tools in the solopreneur lane.

---

## 📁 File layout

```text
helm/
├─ README.md         ← you are here
├─ policy.ts         ← NemoClaw rule set (defaultDeny + spendCaps + voiceCalibration)
├─ prompts.ts        ← CFO + GROWTH + OPS system prompts
└─ demo.ts           ← `npm run demo:helm` — 4-step tick with subagent narration
```

---

## 🪪 License

MIT. Built in <7 days for the Hermes Agent Accelerated Business Hackathon. Every spend in the demo ledger is **mock** unless `STRIPE_SECRET_KEY` is set. The default-deny social posture is **structural** — there is no demo bypass.
