# Hermes Agent skills — Commerce tap

Three installable **Hermes Agent** skills, in the real
[agentskills.io](https://agentskills.io) / Hermes `SKILL.md` format. They run
*inside* the Hermes Agent (the host platform), not beside it.

```
skills/
└── commerce/
    ├── conduct/   SKILL.md + scripts/run.mjs   → /conduct
    ├── waybill/   SKILL.md + scripts/run.mjs   → /waybill
    └── helm/      SKILL.md + scripts/run.mjs   → /helm
```

Each folder is a self-contained skill: YAML frontmatter (`name`, `description`,
`version`, `author`, `license`, `metadata.hermes.*` incl. a `blueprint` cron),
a markdown procedure, and a bundled runner referenced via `${HERMES_SKILL_DIR}`.

## Install into Hermes Agent

```bash
# from a local checkout of this repo
hermes skills install ./skills/commerce/conduct
hermes skills install ./skills/commerce/waybill
hermes skills install ./skills/commerce/helm

# or by URL
hermes skills install https://raw.githubusercontent.com/FusionCube18712/hermes-commerce-runtime/main/skills/commerce/conduct/SKILL.md --name conduct
```

The skill directory is copied to `~/.hermes/skills/commerce/<name>/`. List with
`hermes skills list` (or `/skills` in chat). Each becomes a slash command:

```
/conduct   chase the overdue BlueDoor invoice
/waybill   book Chicago → Dallas, reefer, 38k lbs, pickup tomorrow 7am
/helm      run the Monday board and show me the approval digest
```

## What runs

Invoking a skill runs one full commerce tick against the shared runtime
(`src/runtime/`): NemoClaw policy gate → NVIDIA safety NIM → Hermes-4 reasoning →
Stripe (charge / Connect / Issuing) + Stripe Projects provisioning → append-only
ledger. Mock-first: works with zero keys. Set `metadata.hermes.config.hermes_use_live`
to `"1"` (plus the keys documented in each `SKILL.md`) to call the real models.

## Scheduled operation (blueprints)

Each skill declares a `metadata.hermes.blueprint` cron so the Hermes Agent can
run it unattended:

| Skill   | Blueprint        | Cadence                          |
|---------|------------------|----------------------------------|
| conduct | `0 9 * * 1-5`    | Weekday 09:00 AR sweep           |
| waybill | `0 6-18 * * 1-5` | Hourly business-hours load board |
| helm    | `0 9 * * 1`      | Monday 09:00 board run           |
