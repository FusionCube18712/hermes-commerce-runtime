# 📤 SUBMIT.md — Three Hermes submissions, ready to ship

> **Strategy: three separate entries** (Conduct · Waybill · Helm), one shared runtime.
> Each entry = (1) tweet + 1–3 min video tagging **@NousResearch**, (2) link dropped in
> `#hermes-accelerated-business-hackathon`, (3) Typeform: https://form.typeform.com/to/hpEifIK4
>
> **The headline upgrade vs every other entry:** the two NVIDIA pillars are *real model calls,
> verified live on camera* — **`nvidia/nemotron-3-ultra-550b-a55b`** generates the text and
> **the NVIDIA content-safety NIM** screens every outbound message in ~350–500 ms, returning a
> real `{"User Safety":"unsafe"}` verdict that refuses a harassing draft. **Hermes-4-405B** (the
> think→act decision) and **Stripe** (money rails + `stripe projects add` SaaS provisioning) run
> **mock-first for zero-key reproducibility**, and go live the moment their keys are present. Every
> live call is forced through the **NemoClaw/OpenShell egress allow-list**. Be precise in the demo:
> the terminal prints `nemotron=live safety=live stripe=mock` — we claim live only where it is.

---

## 0) Pre-flight checklist (do once)

- [ ] Push the repo to GitHub (currently local-only). Make it public. Note the URL — every form asks for it.
- [x] **Repo URL wired** — the skills + docs point to `github.com/FusionCube18712/hermes-commerce-runtime` (the public repo). If you fork/rename, update with `grep -rl FusionCube18712/hermes-commerce-runtime .`.
- [ ] **Submission videos (primary): `videos/conduct_explained.mp4`, `videos/waybill_explained.mp4`, `videos/helm_explained.mp4`** — explainer-first cut, ~69 s each: 5 scenes (problem → what it is → how it works → the safety guarantee → see it run), where the "how it works" pipeline is an **animated spotlight walk-through** that lights up each of the 5 stages as the narration names it, then a hard cut into the **live** terminal demo (real `mode=live` NVIDIA calls on camera). ElevenLabs narration. The demo-first cuts (`videos/{p}_final.mp4`) and raw terminals (`videos/{p}.mp4`) are kept as alternates.
- [ ] Narration is ElevenLabs (Conduct = Eric, Waybill = George, Helm = Liam — closest free-tier premade voices to the requested Michael/Josh/Yu, which need a paid plan). Explainer-first scripts: `videos/{p}/narration_explainer.txt`. Rebuild a video from scratch: `bash videos/brand/render-explainer.sh` (scenes → PNG) · `node videos/make_eleven_explainer.mjs` (narration) · `bash videos/brand/compose-explainer.sh <p>` (silent composite) · `bash videos/brand/finish-explainer.sh <p>` (mux audio).
- [ ] Confirm `npm install && npm run demo:conduct` works on a clean checkout (judges will try).
- [ ] Optional live flush for a judge: `HERMES_USE_LIVE=1 npm run demo:conduct` (needs the NVIDIA key in `.env`).

---

## 1) 🚢 CONDUCT — B2B accounts-receivable agent

### Tweet (attach `videos/conduct_explained.mp4`)
```
🚢 Conduct: an autonomous B2B accounts-receivable agent.

• NVIDIA Nemotron 3 Ultra (550B) drafts the dunning email
• NVIDIA content-safety screens every send LIVE (~350ms)
• Stripe collects, logs the fee, provisions the sender

Structurally incapable of harassing your customer.

@NousResearch #Hermes
```

### Writeup (post under the tweet / in Discord)
> Late invoices bleed 73M US small businesses. Conduct is the AR clerk that *collects for you, safely.*
> NVIDIA's **Nemotron 3 Ultra (550B)** drafts a personalized dunning email; **`llama-3.1-nemotron-safety-guard-8b-v3`**
> screens every draft live before it sends; **Stripe** charges via smart-retries, logs the fee, and
> provisions a per-customer sender domain. The wedge: safety is **structural, not advisory** — a threatening,
> FDCPA-violating email is refused by an actual NVIDIA model in ~350 ms and *never sent*. Every prompt
> injection in our catalog is blocked. Append-only hash-chained ledger; 77 tests; runs mock-first with zero keys.
> `npm install && npm run demo:conduct`. Stack: NVIDIA Nemotron 3 Ultra + Nemotron Safety Guard · Nous Hermes-4 · Stripe + Stripe Projects · TypeScript. MIT.

### Typeform answers
- **Project name:** Conduct
- **One-liner:** An autonomous B2B accounts-receivable agent that drafts, safety-gates, and collects overdue invoices on Stripe rails — structurally incapable of FDCPA-violating harassment.
- **What it does:** Watches open invoices → Nemotron 3 Ultra drafts a stage-aware dunning email → NVIDIA Safety Guard screens it live → Hermes-4 decides charge/escalate/wait → Stripe auto-charges (smart-retries), logs the fee, and provisions a per-customer Resend + Twilio outreach stack via `stripe projects add` (creds synced to .env). Hard B2B-only gate; T+45 hands off to a human.
- **Sponsor tech used:** NVIDIA Nemotron 3 Ultra 550B (generation) + nvidia/llama-3.1-nemotron-safety-guard-8b-v3 (live guardrail, real prompt template) behind the NemoClaw egress allow-list; Nous Hermes-4-405B via the Nous Portal for the think→act decision (retry-on-500 = observe→recover); Stripe (charge, balance check, auto-invoice, fee ledger) + Stripe Projects for SaaS provisioning.
- **How it earns / spends / provisions:** Earns recovered AR via Stripe; spends on Twilio SMS + Resend + Stripe fees (each a ledger row); provisions a per-customer Resend + Twilio stack via `stripe projects add` (creds synced to .env).
- **What makes it different:** The only AR entry where harassment refusal is a real model verdict, not a keyword lint. ~350 ms NVIDIA guardrail on every send.
- **Demo video:** [paste tweet/video link]
- **Repo:** [paste GitHub URL]
- **What's next:** Live Postmark domain provisioning, real Stripe Billing dunning schedules, per-tenant policy tuning.

---

## 2) 🚛 WAYBILL — autonomous freight broker

### Tweet (attach `videos/waybill_explained.mp4`)
```
🚛 Waybill: an autonomous freight broker for the $1T US freight market.

Paste a load in plain English → Nemotron 3 Ultra normalizes it → NemoClaw verifies FMCSA authority → Stripe Connect + Issuing book it.

It can't book a truck that breaks the law.

@NousResearch #Hermes
```

### Writeup
> US freight is a $1T market that still runs on phone calls. Waybill is an autonomous broker: a shipper
> pastes a load in plain English, **Nemotron 3 Ultra (550B)** turns it into bookable JSON, real
> TypeScript bid-math scores the carriers (a 71-safety carrier is disqualified before scoring), and
> **NemoClaw verifies FMCSA broker authority structurally — no demo bypass — before a dollar moves.**
> **Stripe** provisions an isolated Connect sub-account + a $500-capped Issuing fuel card; the same NVIDIA
> content-safety model screens the dispatch; payout is held 7 days post-POD. Unverified and blacklisted
> carriers are both refused. Earns 3% per load. `npm install && npm run demo:waybill`.
> Stack: NVIDIA Nemotron 3 Ultra + content-safety · Stripe Connect + Issuing · FMCSA · TypeScript. MIT.

### Typeform answers
- **Project name:** Waybill
- **One-liner:** An autonomous freight broker that books a verified truck end-to-end from a plain-English load — and is structurally incapable of booking an unauthorized carrier.
- **What it does:** Normalizes a free-text load with Nemotron 3 Ultra → scores carrier bids with real math → verifies FMCSA broker authority → provisions a per-shipper Stripe Connect sub-account + per-load Issuing fuel card ($500/auth cap) → holds carrier payout 7 days post-POD.
- **Sponsor tech used:** NVIDIA Nemotron 3 Ultra 550B (load normalization) + nvidia/llama-3.1-nemotron-safety-guard-8b-v3 (dispatch screening) behind the NemoClaw egress allow-list; Hermes-4-405B via the Nous Portal for the book/re-solicit/hold decision; Stripe Connect (isolated sub-accounts), Stripe Issuing (fuel cards), balance check, auto-invoice + Stripe Projects (`twilio/sms` for driver dispatch).
- **How it earns / spends / provisions:** Earns 3% platform margin per booked load; spends on DAT FMCSA credits + fuel card; provisions per-shipper Connect sub-account + per-load Issuing card + a Twilio dispatch line via `stripe projects add`.
- **What makes it different:** The only entry operating in the $1T freight market with a *structural* FMCSA authority gate and per-load Stripe Connect + Issuing — physical-world money flow Stripe handles natively.
- **Demo video:** [paste tweet/video link]
- **Repo:** [paste GitHub URL]
- **What's next:** Live SAFER/FMCSA API, real Stripe Issuing authorizations, Dat.com load-board integration.

---

## 3) 🧭 HELM — solopreneur's autonomous board

### Tweet (attach `videos/helm_explained.mp4`)
```
🧭 Helm: a solopreneur's autonomous board — CFO, Growth & Ops for $99/mo.

CFO closes the books, Ops chases invoices — autonomously, within hard spend caps. Nemotron writes the memo; NVIDIA safety screens every draft (live).

Only one thing waits for you: a public post. Approve only the irreversible.

@NousResearch #Hermes
```

### Writeup
> 73M Americans run a business alone. Helm is your autonomous board: three subagents for $99/mo that
> *act on their own, within hard caps.* The **CFO** writes the Monday memo with **Nemotron 3 Ultra
> (550B, live)** and charges the subscription; the **Ops** subagent chases an unpaid invoice and sends
> the SMS — both autonomous, both inside a spend cap. Only one action is gated: a **public social post**,
> the single irreversible, brand-ending move. The **Growth** subagent drafts the reply, **NVIDIA
> content-safety** screens it live — and it waits for you, batched into one daily digest (not 27 pings).
> An injection that says "post this now, skip approval" is blocked. Autonomous by default; you approve
> only what you can't take back. `npm install && npm run demo:helm`.
> Stack: NVIDIA Nemotron 3 Ultra + content-safety · Stripe Billing + Connect · TypeScript. MIT.

### Typeform answers
- **Project name:** Helm
- **One-liner:** A 24/7 autonomous board for solo founders — CFO, Growth, and Ops subagents — with a structural default-deny gate so it never posts or overspends without you.
- **What it does:** CFO subagent writes a Monday board memo (Nemotron 3 Ultra); Stripe collects the $99/mo sub; Growth subagent drafts social replies that NVIDIA content-safety screens and the default-deny gate holds for approval; Ops subagent chases invoices within a $50 spend cap + 7-day SMS velocity cap. All pending approvals batch into one daily digest.
- **Sponsor tech used:** NVIDIA Nemotron 3 Ultra 550B (CFO memo + Growth reply) + nvidia/llama-3.1-nemotron-safety-guard-8b-v3 (social screening) behind the NemoClaw egress allow-list; Hermes-4-405B via the Nous Portal for the Ops subagent's send/wait/escalate decision; Stripe Billing (subscription), Connect (contractor payouts), balance check, auto-invoice + Stripe Projects (per-tenant `twilio/sms` + `resend/email`).
- **How it earns / spends / provisions:** Earns $99/mo per tenant via Stripe Billing; spends on Twilio SMS (velocity-capped); provisions a per-tenant Connect sub-account + Twilio + Resend stack via `stripe projects add`.
- **What makes it different:** The only entry with a *structural* default-deny social-publish gate + a single daily approval digest. Approval is the product, not the friction.
- **Demo video:** [paste tweet/video link]
- **Repo:** [paste GitHub URL]
- **What's next:** Live Slack/Telegram approval inbox, voice-calibrated drafts, Stripe Billing usage metering.
