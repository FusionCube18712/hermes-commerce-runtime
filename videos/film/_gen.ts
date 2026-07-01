/**
 * Generation cache for the film cuts.
 *
 * Nemotron 3 Ultra 550B is a real model on a shared NIM — cold-start latency
 * swings 6–55s, which would stall a screen recording. So we generate each
 * email/memo ONCE for real (live), persist the genuine model output + its
 * measured latency to videos/film/cache/, and replay that during recording.
 *
 * The content shown on screen is therefore real Nemotron 3 Ultra output — we
 * only avoid making the viewer watch a 30s spinner. Content-safety stays live.
 *
 * Modes (env):
 *   HERMES_FILM_RECORD=1  → always call live and (re)write the cache.
 *   otherwise             → use cache if present, else call live and cache it.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { NemotronClient, NemotronRequest } from "../../src/runtime/nemotron.js";

const CACHE_DIR = "videos/film/cache";

export interface CachedGen {
  content: string;
  latencyMs: number;
  cached: boolean;
}

export async function loadOrGenerate(
  nemotron: NemotronClient,
  key: string,
  req: NemotronRequest,
): Promise<CachedGen> {
  const path = `${CACHE_DIR}/${key}.json`;
  const record = process.env["HERMES_FILM_RECORD"] === "1";
  if (!record && existsSync(path)) {
    const j = JSON.parse(readFileSync(path, "utf8")) as { content: string; latencyMs: number };
    return { content: j.content, latencyMs: j.latencyMs, cached: true };
  }
  const r = await nemotron.generateTimed(req);
  try {
    if (!existsSync(dirname(path))) mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ content: r.content, latencyMs: r.latencyMs, model: nemotron.mode }, null, 2));
  } catch {
    /* cache write is best-effort */
  }
  return { content: r.content, latencyMs: r.latencyMs, cached: false };
}
