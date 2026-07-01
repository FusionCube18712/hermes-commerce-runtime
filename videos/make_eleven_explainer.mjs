// ElevenLabs narration for the explainer-first cut. One voice per project.
// Reads videos/{p}/narration_explainer.txt → writes narration_explainer.mp3.
// Usage: node videos/make_eleven_explainer.mjs
import { readFileSync, writeFileSync } from "node:fs";

const KEY = process.env.ELEVEN_API_KEY;
if (!KEY) { console.error("Set ELEVEN_API_KEY in the environment (no key is committed)."); process.exit(1); }
const MODEL = "eleven_multilingual_v2";
const MAP = {
  conduct: { voice: "cjVigY5qzO86Huf0OWal", name: "Eric" },
  waybill: { voice: "JBFqnCBsd6RMkjVDRZzb", name: "George" },
  helm:    { voice: "TX3LPaxmHKxFdv7VOQHJ", name: "Liam" },
};

async function gen(project) {
  const { voice, name } = MAP[project];
  const text = readFileSync(`videos/${project}/narration_explainer.txt`, "utf8").replace(/\s+/g, " ").trim();
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: MODEL,
      voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.12, use_speaker_boost: true },
    }),
  });
  if (!r.ok) { console.log(`[${project}] HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`); return; }
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(`videos/${project}/narration_explainer.mp3`, buf);
  console.log(`[${project}] OK (${name}) -> videos/${project}/narration_explainer.mp3  ${Math.round(buf.length / 1024)} KB`);
}

for (const p of Object.keys(MAP)) await gen(p);
console.log("DONE");
