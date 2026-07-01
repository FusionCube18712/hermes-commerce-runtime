#!/usr/bin/env bash
# Build {project}_explained_silent.mp4 = animated explainer scenes (Ken Burns + crossfades),
# then a hard cut into the terminal demo on the branded frame. Audio added separately.
#
# Scene durations are NOT guessed — they are derived from faster-whisper word timing
# (videos/{P}/timing.json) so every scene is on screen exactly while its line is spoken,
# and the terminal demo is time-stretched to land its final frame on the last narrated word.
set -euo pipefail
cd "$(dirname "$0")/../.."            # repo root
export PATH="/opt/homebrew/bin:$PATH"

P="$1"                                # conduct | waybill | helm
B="videos/brand"; E="$B/exp"
TERM="videos/${P}.mp4"
FRAME="$B/${P}_frame.png"
OUT="$B/_${P}_explained_silent.mp4"
XF=0.5; FPS=30; LEAD=0.8; TAIL=1.0
SC=(problem product pipeline safety handoff)

dur(){ ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }

# ---- 0) derive scene durations + terminal target from whisper timing ----------------
# Anchors = the audio start time of the line that opens each scene. Scene i is held from
# its anchor to the next anchor; +XF is added to the cross-faded scenes so the dissolve is
# centred on the boundary (net timeline still lands each scene start on its narrated line).
TIMING=$(XF="$XF" LEAD="$LEAD" TAIL="$TAIL" node videos/brand/scene-timing.mjs "$P")
read -r D0 D1 D2 D3 D4 TERMT <<< "$TIMING"
DUR=("$D0" "$D1" "$D2" "$D3" "$D4")
echo "[$P] scene durs = ${DUR[*]}  terminal_target=${TERMT}s"

# ---- 1) per-scene clips --------------------------------------------------------------
# Scenes 0,1,3,4 = single Ken-Burns still. Scene 2 (pipeline) is instead an animated
# spotlight walk-through: 5 stills (one per active card) cross-faded and timed to the
# narration, so the 26–41s "how it works" hold reads as a live walk-through, not a
# frozen slide. Net length still equals DUR[2], so the outer xfade chain is untouched.
mk_kenburns(){ # <png> <dur> <out>
  local IMG="$1" D="$2" OUT="$3" FRAMES
  FRAMES=$(node -e "console.log(Math.round($D*$FPS))")
  ffmpeg -y -v error -loop 1 -i "$IMG" \
    -filter_complex "scale=3840:2160,zoompan=z='min(zoom+0.0004,1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${FRAMES}:s=1920x1080:fps=${FPS},format=yuv420p,setsar=1" \
    -t "$D" -r $FPS -c:v libx264 -preset medium -crf 19 "$OUT"
}

for i in 0 1 3 4; do
  mk_kenburns "$E/${P}_${SC[$i]}.png" "${DUR[$i]}" "$B/_${P}_s${i}.mp4"
done

# scene 2 — animated pipeline spotlight (5 stills → crossfade)
XFI=0.4
read -r PB0 PB1 PB2 PB3 PB4 <<< "$(XF="$XF" node videos/brand/pipeline-beats.mjs "$P")"
PBEATS=("$PB0" "$PB1" "$PB2" "$PB3" "$PB4")
for k in 0 1 2 3 4; do
  D="${PBEATS[$k]}"
  [ "$k" -lt 4 ] && D=$(node -e "console.log((${D}+${XFI}).toFixed(3))")   # +pad for the outgoing dissolve
  FR=$(node -e "console.log(Math.round($D*$FPS))")
  ffmpeg -y -v error -loop 1 -i "$E/${P}_pipeline_$((k+1)).png" \
    -filter_complex "scale=1920:1080,fps=${FPS},format=yuv420p,setsar=1" \
    -t "$D" -r $FPS -c:v libx264 -preset medium -crf 19 "$B/_${P}_p${k}.mp4"
done
node - "${PBEATS[@]}" "$XFI" > "$B/_pfc_${P}.txt" <<'NODE'
const a = process.argv.slice(2).map(Number);
const xf = a.pop(); const B = a;                 // 5 visible spotlight-beat durations
const D = B.map((b, i) => (i < 4 ? b + xf : b)); // raw sub-clip lengths
const L = [];
for (let i = 0; i < D.length; i++) L.push(`[${i}:v]setsar=1,fps=30[v${i}]`);
let acc = D[0], cur = 'v0';
for (let i = 1; i < D.length; i++) {
  const off = (acc - xf).toFixed(3);
  const out = (i === D.length - 1) ? 'vout' : `x${i}`;
  L.push(`[${cur}][v${i}]xfade=transition=fade:duration=${xf}:offset=${off}[${out}]`);
  acc = acc + D[i] - xf; cur = out;
}
process.stdout.write(L.join(';\n'));
NODE
ffmpeg -y -v error \
  -i "$B/_${P}_p0.mp4" -i "$B/_${P}_p1.mp4" -i "$B/_${P}_p2.mp4" -i "$B/_${P}_p3.mp4" -i "$B/_${P}_p4.mp4" \
  -filter_complex_script "$B/_pfc_${P}.txt" -map "[vout]" \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r $FPS "$B/_${P}_s2.mp4"
rm -f "$B"/_${P}_p?.mp4 "$B/_pfc_${P}.txt"

# ---- 2) xfade the 5 scene clips into the explainer -----------------------------------
node - "${DUR[@]}" "$XF" > "$B/_fc_${P}.txt" <<'NODE'
const a = process.argv.slice(2).map(Number);
const xf = a.pop(); const D = a;
const L = [];
for (let i = 0; i < D.length; i++) L.push(`[${i}:v]setsar=1,fps=30[v${i}]`);
let acc = D[0], cur = 'v0';
for (let i = 1; i < D.length; i++) {
  const off = (acc - xf).toFixed(3);
  const out = (i === D.length - 1) ? 'vout' : `x${i}`;
  L.push(`[${cur}][v${i}]xfade=transition=fade:duration=${xf}:offset=${off}[${out}]`);
  acc = acc + D[i] - xf; cur = out;
}
process.stdout.write(L.join(';\n'));
NODE
ffmpeg -y -v error \
  -i "$B/_${P}_s0.mp4" -i "$B/_${P}_s1.mp4" -i "$B/_${P}_s2.mp4" -i "$B/_${P}_s3.mp4" -i "$B/_${P}_s4.mp4" \
  -filter_complex_script "$B/_fc_${P}.txt" -map "[vout]" \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r $FPS "$B/_${P}_expl.mp4"

# ---- 3) demo segment: branded frame + terminal overlay, time-stretched to TERMT ------
# setpts factor = TERMT/TLEN stretches (or compresses) the recording so its last frame
# lands exactly on the narration's final word — the terminal stays in sync with the
# step-by-step narration describing it.
TLEN=$(dur "$TERM")
PTS=$(node -e "console.log(($TERMT/$TLEN).toFixed(5))")
ffmpeg -y -v error -loop 1 -i "$FRAME" -i "$TERM" \
  -filter_complex "[1:v]scale=1200:818:flags=lanczos,fps=${FPS},setpts=PTS*${PTS},setsar=1[t];[0:v]scale=1920:1080,setsar=1[bg];[bg][t]overlay=360:194:shortest=1[m];[m]fade=t=in:st=0:d=0.5,format=yuv420p[v]" \
  -map "[v]" -t "$TERMT" -r $FPS -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "$B/_${P}_demo.mp4"

# ---- 4) concat explainer + demo ------------------------------------------------------
printf "file '_%s_expl.mp4'\nfile '_%s_demo.mp4'\n" "$P" "$P" > "$B/_${P}_cat.txt"
ffmpeg -y -v error -f concat -safe 0 -i "$B/_${P}_cat.txt" -c copy "$OUT"

rm -f "$B"/_${P}_s?.mp4 "$B/_${P}_expl.mp4" "$B/_${P}_demo.mp4" "$B/_${P}_cat.txt" "$B/_fc_${P}.txt"
echo "[$P] silent → $OUT  ($(dur "$OUT")s)"
