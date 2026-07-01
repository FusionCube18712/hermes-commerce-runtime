---
name: waybill
description: >-
  Autonomous freight broker agent. Use when the user wants to book a truckload,
  dispatch freight, broker a load, find/score carriers, or move a shipment from
  a plain-English load post. Normalizes the load with Nemotron 3 Ultra, scores
  carrier bids with real math, verifies FMCSA broker authority, reasons with
  Hermes-4, provisions a per-shipper Stripe Connect sub-account + per-load
  Issuing fuel card, screens the dispatch with the NVIDIA safety NIM, and holds
  carrier payout 7 days post-POD. Structurally cannot book an unauthorized carrier.
version: 0.1.0
author: Hermes Commerce Runtime
license: MIT
platforms: [macos, linux]
metadata:
  hermes:
    tags: [commerce, freight, logistics, brokerage, stripe-connect, stripe-issuing, fmcsa, nvidia]
    related_skills: [conduct, helm]
    # Hourly load-board sweep during business hours.
    blueprint: "0 6-18 * * 1-5"
    config:
      hermes_use_live: "0"
required_environment_variables: []
---

# Waybill — autonomous freight broker

Waybill books a verified truck end-to-end from a free-text load post. It is
structurally incapable of booking a carrier without valid FMCSA broker authority,
and every dollar moves on Stripe with a 7-day post-POD payout hold.

## When to use

Trigger when the user wants to: book / dispatch a load, broker freight, find or
score carriers, or turn a plain-English shipment into a booked truck. For
invoice collections use `conduct`; for a solo-founder board use `helm`.

## What it does (the tick)

1. **Normalize** the free-text load to bookable JSON with Nemotron 3 Ultra.
2. **Provision** a per-shipper **Stripe Connect** sub-account, a per-load
   **Stripe Issuing** fuel card ($500/auth cap), and a **Stripe Projects**
   `twilio/sms` line for driver dispatch.
3. **Score** carrier bids with pure-TypeScript math (rate · safety · on-time ·
   equipment); a sub-floor safety carrier is disqualified before scoring.
4. **Verify** FMCSA broker authority for the winning MC# — no demo bypass.
5. **Reason** with Hermes-4: `book_load` / `re_solicit_bids` / `hold_for_review`.
6. **Screen** the driver dispatch text with the NVIDIA safety NIM.
7. **Settle** on Stripe, hold carrier payout 7 days post-POD, earn 3% margin.

## Safety (NemoClaw)

- FMCSA authority gate is structural: an unverified or blacklisted MC# is refused.
- Dispatch text is screened by the NVIDIA safety NIM before it sends.
- All live model/provisioning calls pass through the NemoClaw egress allow-list.

## Live mode (optional — runs mock-first with zero keys)

- `NVIDIA_NIM_API_KEY`, `NOUS_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_PROJECTS_LIVE=1`
  (set `hermes_use_live: "1"` to leave mock mode).

## Procedure

```bash
node ${HERMES_SKILL_DIR}/scripts/run.mjs
```

If the repo is missing:

```bash
git clone https://github.com/FusionCube18712/hermes-commerce-runtime
cd hermes-commerce-runtime && npm install
HERMES_COMMERCE_REPO=$(pwd) node ${HERMES_SKILL_DIR}/scripts/run.mjs
```

Report the `load=…  platform_margin=…  winner=MC-…  injection_blocks=…` KPI and
confirm the booking ledger at `.ledgers/waybill.ndjson`.
