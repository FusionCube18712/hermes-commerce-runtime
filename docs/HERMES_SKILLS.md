# 🔌 HERMES_SKILLS.md — three installable Hermes Agent skills

> The brief: *"NVIDIA integrations let your team run agents … with access to
> **their extensive agent skills**."* These three projects ship as real
> **Hermes Agent skills** that install into the host platform and run as slash
> commands or scheduled blueprints.

The skills live in [`skills/commerce/`](../skills) and use the real
[agentskills.io](https://agentskills.io) / Hermes **`SKILL.md`** format — a YAML
frontmatter descriptor plus a markdown procedure, with bundled helper scripts.
(An earlier draft of this file used an invented `hermes.research/skills/v1`
schema; it has been replaced with the format the Hermes Agent actually loads.)

## The real SKILL.md format

```
~/.hermes/skills/
└── commerce/
    └── conduct/
        ├── SKILL.md          # YAML frontmatter + markdown body
        └── scripts/run.mjs   # bundled runner, referenced via ${HERMES_SKILL_DIR}
```

Frontmatter we use (per the Hermes developer guide):

| Field | Purpose |
|---|---|
| `name` | slash-command id (`/conduct`) |
| `description` | trigger text — how the agent decides to load the skill |
| `version`, `author`, `license` | required metadata |
| `platforms` | `[macos, linux]` |
| `metadata.hermes.tags` | discovery keywords |
| `metadata.hermes.related_skills` | cross-links (`waybill`, `helm`) |
| `metadata.hermes.blueprint` | cron for unattended scheduled runs |
| `metadata.hermes.config` | non-secret settings (`hermes_use_live`) stored in `config.yaml` |

Body tokens: `${HERMES_SKILL_DIR}` (skill path), `${HERMES_SESSION_ID}`.

## Install

```bash
hermes skills install ./skills/commerce/conduct   # → ~/.hermes/skills/commerce/conduct
hermes skills install ./skills/commerce/waybill
hermes skills install ./skills/commerce/helm
hermes skills list                                # or /skills in chat
```

Then invoke as slash commands:

```
/conduct  chase the overdue BlueDoor invoice
/waybill  book Chicago → Dallas, reefer, 38k lbs, pickup tomorrow 7am
/helm     run the Monday board and show me the approval digest
```

## What each skill maps to

| Skill | Domain | Runtime entry | Blueprint |
|---|---|---|---|
| [`conduct`](../skills/commerce/conduct/SKILL.md) | B2B accounts-receivable | `npm run demo:conduct` | `0 9 * * 1-5` |
| [`waybill`](../skills/commerce/waybill/SKILL.md) | Freight brokerage | `npm run demo:waybill` | `0 6-18 * * 1-5` |
| [`helm`](../skills/commerce/helm/SKILL.md) | Solopreneur ops board | `npm run demo:helm` | `0 9 * * 1` |

All three drive the shared runtime in [`src/runtime/`](../src/runtime): NemoClaw
policy gate + egress allow-list → NVIDIA Nemotron 3 Ultra + safety NIM → Hermes-4
reasoning (Nous Portal) → Stripe + Stripe Projects → append-only NDJSON ledger.
Mock-first with zero keys; see each `SKILL.md` for the live-mode variables.

## Validation harness

```bash
npm run typecheck                       # tsc --noEmit (strict)
npm test                                # 77 tests
node skills/commerce/conduct/scripts/run.mjs   # run a skill end-to-end
grep -c '"kind":"policy-deny"' .ledgers/conduct.ndjson   # expect ≥ 1
```
