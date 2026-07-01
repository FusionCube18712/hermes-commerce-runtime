// Compute the 5 spotlight-beat durations for the animated pipeline scene.
// Usage: node videos/brand/pipeline-beats.mjs <conduct|waybill|helm>
// Prints: "b0 b1 b2 b3 b4"  — visible durations (seconds) that sum to the
// pipeline scene duration DUR[2] (same value scene-timing.mjs derives).
//
// Each beat is when one of the 5 cards holds the spotlight. Card 1 runs from the
// pipeline anchor to card 2's first-named word, etc. Where a project's narration
// walks the cards in order (conduct, waybill) we word-anchor the boundaries from
// faster-whisper timing; otherwise (helm) we fall back to an even 5-way split so
// the spotlight still advances steadily instead of holding on one static frame.
import { readFileSync } from "node:fs";

const P = process.argv[2];
const XF = Number(process.env.XF ?? 0.5);

// Scene span anchors — identical REs to scene-timing.mjs so the beats sum to DUR[2].
const SPAN = {
  conduct: { start: /Here is how/, end: /wedge/ },
  waybill: { start: /Paste a load/, end: /structurally incapable/ },
  helm:    { start: /key idea/, end: /Only one action/ },
}[P];
// Internal card boundaries (first word that names cards 2..5), in card order.
// Empty ⇒ even split.
// Boundaries key off faster-whisper's actual (sometimes misspelled) tokens:
// "Nemotron"→"Nematron", "bid"→"bit", so we anchor on robust nearby words.
const BOUNDS = {
  conduct: [/^nem/i, /^safety/i, /^hermes/i, /^stripe/i],
  waybill: [/^real/i, /regulator/i, /^hermes/i, /^stripe/i],
  helm: [],
}[P];
if (!SPAN) throw new Error(`unknown project: ${P}`);

const t = JSON.parse(readFileSync(`videos/${P}/timing.json`, "utf8"));
const seg = (re) => {
  const s = t.segments.find((s) => re.test(s.text));
  if (!s) throw new Error(`${P}: anchor not found for ${re}`);
  return s.start;
};
const start = seg(SPAN.start);
const end = seg(SPAN.end);
const total = end - start + XF; // == DUR[2]

const clean = (w) => w.replace(/[^A-Za-z0-9-]/g, "");
function wordAnchors() {
  const bounds = [];
  let cursor = start + 0.3; // must advance past the scene start
  for (const re of BOUNDS) {
    const hit = t.words.find((w) => w.s >= cursor && re.test(clean(w.w)));
    if (!hit) return null; // give up → even split
    bounds.push(hit.s);
    cursor = hit.s + 0.2;
  }
  // monotonic check
  for (let i = 1; i < bounds.length; i++) if (bounds[i] <= bounds[i - 1]) return null;
  return bounds;
}

let beats;
const anchors = BOUNDS.length ? wordAnchors() : null;
if (anchors) {
  const cuts = [start, ...anchors, end];
  beats = [];
  for (let i = 0; i < 5; i++) beats.push(cuts[i + 1] - cuts[i]);
  // fold the trailing XF pad (that a static DUR[2] clip carries) into the last beat
  beats[4] += XF;
} else {
  beats = Array(5).fill(total / 5);
}
process.stdout.write(beats.map((b) => b.toFixed(3)).join(" ") + "\n");
