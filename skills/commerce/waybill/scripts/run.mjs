#!/usr/bin/env node
/**
 * Hermes Agent skill runner — Waybill freight-broker tick.
 *
 * Locates the `hermes-commerce-runtime` repo (walking up from the skill dir,
 * or via HERMES_COMMERCE_REPO), installs deps on first run, and executes one
 * full Waybill tick (`npm run demo:waybill`). Runs mock-first with zero keys.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = "waybill";
const skillDir = dirname(fileURLToPath(import.meta.url));

function findRepoRoot(start) {
  let dir = resolve(start);
  for (let i = 0; i < 10; i++) {
    const pkg = join(dir, "package.json");
    if (existsSync(pkg)) {
      try {
        if (JSON.parse(readFileSync(pkg, "utf8")).name === "hermes-commerce-runtime") return dir;
      } catch {
        /* keep walking */
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const repo =
  process.env.HERMES_COMMERCE_REPO ||
  findRepoRoot(skillDir) ||
  findRepoRoot(process.cwd());

if (!repo) {
  console.error("✖ hermes-commerce-runtime not found.");
  console.error("  git clone https://github.com/FusionCube18712/hermes-commerce-runtime");
  console.error("  cd hermes-commerce-runtime && npm install");
  console.error("  HERMES_COMMERCE_REPO=$(pwd) node " + join(skillDir, "run.mjs"));
  process.exit(1);
}

if (!existsSync(join(repo, "node_modules"))) {
  console.error("• Installing dependencies (first run)…");
  spawnSync("npm", ["install"], { cwd: repo, stdio: "inherit" });
}

const r = spawnSync("npm", ["run", `demo:${PROJECT}`], { cwd: repo, stdio: "inherit" });
process.exit(r.status ?? 0);
