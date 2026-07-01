#!/usr/bin/env bash
# Mux explainer-first narration over the silent composite → videos/{p}_explained.mp4
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="/opt/homebrew/bin:$PATH"
P="$1"; LEAD=0.8; TAIL=1.0
SIL="videos/brand/_${P}_explained_silent.mp4"
VO="videos/${P}/narration_explainer.mp3"
OUT="videos/${P}_explained.mp4"
MS=$(node -e "console.log(Math.round($LEAD*1000))")
dur(){ ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
# Target length = lead-in + full narration + tail, so the punchline never gets cut.
# Hold the final branded frame (tpad clone) when the narration outlasts the visuals.
TARGET=$(node -e "console.log(($(dur "$VO")+$LEAD+$TAIL).toFixed(3))")
ffmpeg -y -v error -i "$SIL" -i "$VO" \
  -filter_complex "[0:v]tpad=stop_mode=clone:stop_duration=${TARGET}[v];[1:a]aresample=48000,adelay=${MS}|${MS},apad[a]" \
  -map "[v]" -map "[a]" -t "$TARGET" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 "$OUT"
dur(){ ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
echo "[$P] DONE → $OUT  ($(dur "$OUT")s, audio=$(ffprobe -v error -select_streams a -show_entries stream=codec_name -of csv=p=0 "$OUT"))"
