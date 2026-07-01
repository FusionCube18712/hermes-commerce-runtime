#!/usr/bin/env bash
# Composite a professional branded video per project:
#   intro card  →  [branded frame + terminal video overlay]  →  outro card
# with ElevenLabs narration over the timeline. The terminal's final KPI frame is
# held so the voiceover finishes over it before the outro card.
set -euo pipefail
cd "$(dirname "$0")/../.."          # repo root
export PATH="/opt/homebrew/bin:$PATH"

P="$1"                               # conduct | waybill | helm
B="videos/brand"
TERM="videos/${P}.mp4"               # raw terminal recording (1320x900)
VO="videos/${P}/narration.mp3"       # ElevenLabs narration
OUT="videos/${P}_final.mp4"
W=1920; H=1080; FPS=30; LEAD=0.8

dur(){ ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
TLEN=$(dur "$TERM"); NLEN=$(dur "$VO")
# main length: long enough for the demo AND for the narration to finish on the held KPI
M=$(node -e "console.log((Math.max($TLEN, $NLEN + 0.8)).toFixed(2))")
HOLD=$(node -e "console.log((Math.max(0.1, $M - $TLEN)).toFixed(2))")
echo "[$P] term=${TLEN}s narr=${NLEN}s main=${M}s hold=${HOLD}s"

# 1) intro card (4.0s)
ffmpeg -y -v error -loop 1 -i "$B/${P}_intro.png" -t 4.0 -r $FPS \
  -vf "scale=${W}:${H},fade=t=in:st=0:d=0.5,fade=t=out:st=3.55:d=0.45,format=yuv420p" \
  -c:v libx264 -preset medium -crf 18 "$B/_${P}_intro.mp4"

# 2) main = branded frame + terminal overlaid (360,194 · 1200x818), last frame held to ${M}
ffmpeg -y -v error -loop 1 -i "$B/${P}_frame.png" -i "$TERM" \
  -filter_complex "[1:v]scale=1200:818:flags=lanczos,fps=${FPS},tpad=stop_mode=clone:stop_duration=${HOLD}[t];[0:v]scale=${W}:${H}[bg];[bg][t]overlay=360:194:shortest=1[m];[m]fade=t=in:st=0:d=0.4,format=yuv420p[v]" \
  -map "[v]" -t "$M" -c:v libx264 -preset medium -crf 18 "$B/_${P}_main.mp4"

# 3) outro card (5.5s)
ffmpeg -y -v error -loop 1 -i "$B/${P}_outro.png" -t 5.5 -r $FPS \
  -vf "scale=${W}:${H},fade=t=in:st=0:d=0.5,fade=t=out:st=4.9:d=0.6,format=yuv420p" \
  -c:v libx264 -preset medium -crf 18 "$B/_${P}_outro.mp4"

# 4) concat
printf "file '_%s_intro.mp4'\nfile '_%s_main.mp4'\nfile '_%s_outro.mp4'\n" "$P" "$P" "$P" > "$B/_${P}_list.txt"
ffmpeg -y -v error -f concat -safe 0 -i "$B/_${P}_list.txt" \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r $FPS "$B/_${P}_silent.mp4"

# 5) narration over the timeline (0.8s lead), padded; video length wins
ffmpeg -y -v error -i "$B/_${P}_silent.mp4" -i "$VO" \
  -filter_complex "[1:a]aresample=48000,adelay=$(node -e "console.log(Math.round($LEAD*1000))")|$(node -e "console.log(Math.round($LEAD*1000))"),apad[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"

echo "[$P] DONE -> $OUT  ($(dur "$OUT")s)"
rm -f "$B/_${P}_"*.mp4 "$B/_${P}_list.txt"
