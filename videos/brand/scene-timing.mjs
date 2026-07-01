// Derive explainer scene durations + terminal target from faster-whisper word timing.
// Usage: node videos/brand/scene-timing.mjs <conduct|waybill|helm>
// Prints: "d0 d1 d2 d3 d4 termTarget"  (seconds, space-separated)
//
// Each scene is held from the audio start of its opening line to the next scene's
// opening line. +XF is added to the four cross-faded scenes so the dissolve is centred
// on the boundary; the net effect lands every scene start on its narrated line, and the
// terminal demo is stretched to end on the final narrated word.
import { readFileSync } from "node:fs";

const P = process.argv[2];
const XF = Number(process.env.XF ?? 0.5);
const LEAD = Number(process.env.LEAD ?? 0.8);
const TAIL = Number(process.env.TAIL ?? 1.0);

const RE = {
  conduct: { product: /Conduct is/, pipeline: /Here is how/, safety: /wedge/, now: /Now watch/, term: /drafts the email/ },
  waybill: { product: /Waybill is an autonomous/, pipeline: /Paste a load/, safety: /structurally incapable/, now: /Now watch/, term: /load is normal/ },
  helm:    { product: /Helm is your/, pipeline: /key idea/, safety: /Only one action/, now: /Now watch/, term: /Three actions/ },
}[P];
if (!RE) throw new Error(`unknown project: ${P}`);

const t = JSON.parse(readFileSync(`videos/${P}/timing.json`, "utf8"));
const segs = t.segments;
const end = t.words[t.words.length - 1].e;
const at = (re) => {
  const s = segs.find((s) => re.test(s.text));
  if (!s) throw new Error(`${P}: scene anchor not found for ${re}`);
  return s.start;
};
const product = at(RE.product), pipeline = at(RE.pipeline), safety = at(RE.safety), now = at(RE.now), term = at(RE.term);
const span = [product + LEAD, pipeline - product, safety - pipeline, now - safety, term - now];
if (span.some((s) => s <= 0)) throw new Error(`${P}: non-monotonic anchors → ${span.join(",")}`);
const DUR = span.map((s, i) => (i < 4 ? s + XF : s));
const explEff = DUR.reduce((a, b) => a + b, 0) - 4 * XF;
const termTarget = end + LEAD + TAIL - explEff;
process.stdout.write(DUR.map((x) => x.toFixed(2)).join(" ") + " " + termTarget.toFixed(2) + "\n");
