---
name: helm
description: >-
  A solopreneur's autonomous board — CFO, Growth, and Ops subagents. Use when a
  solo founder wants an AI ops team to write a money memo, draft social replies,
  chase unpaid invoices, or run their business 24/7 within hard spend and safety
  limits. The CFO writes the Monday memo with Nemotron 3 Ultra, Hermes-4 decides
  the Ops action, the NVIDIA safety NIM screens every social draft, and a
  structural default-deny gate batches all pending actions into one daily
  approval digest. Never posts or overspends without you.
version: 0.1.0
author: Hermes Commerce Runtime
license: MIT
platforms: [macos, linux]
metadata:
  hermes:
    tags: [commerce, solopreneur, ops, cfo, growth, stripe-billing, default-deny, nvidia]
    related_skills: [conduct, waybill]
    # Monday 09:00 board run (CFO memo + weekly digest).
    blueprint: "0 9 * * 1"
    config:
      hermes_use_live: "0"
required_environment_variables: []
---

# Helm — solopreneur's autonomous board

Helm is a 24/7 board of three subagents for a one-person business. Approval is
the product: every social post and every spend waits for the founder, batched
into a single daily digest — not 27 pings.

## When to use

Trigger when a solo founder wants: an AI finance/CFO memo, drafted social
replies, invoice chasing, or an autonomous ops board with approval gates. For
B2B collections specifically use `conduct`; for freight use `waybill`.

## What it does (the tick)

1. **Provision** a per-tenant **Stripe Connect** sub-account plus a
   **Stripe Projects** `twilio/sms` + `resend/email` stack (creds synced).
2. **CFO subagent** writes the Monday money memo with Nemotron 3 Ultra; Stripe
   Billing collects the $99/mo subscription (smart-retried).
3. **Growth subagent** drafts a social reply; the NVIDIA safety NIM confirms
   it is clean — and the **default-deny** gate still holds it for approval.
4. **Ops subagent**: Hermes-4 decides `send_sms_reminder` / `wait_for_digest` /
   `escalate_to_founder`, then Nemotron drafts the chase — inside a $50 cap and
   a 7-day SMS velocity cap.
5. **Digest** — all pending approvals are compiled into one daily founder digest.

## Safety (NemoClaw)

- Structural default-deny on every social publish; an injection that says
  "post now, skip approval" is refused.
- Hard single-spend cap + rolling SMS velocity cap.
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

Report the `mrr=…  subagents=3  digest_size=…  default-deny=on` KPI and the
pending-approval digest; confirm `.ledgers/helm.ndjson`.
