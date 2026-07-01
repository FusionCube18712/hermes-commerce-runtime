#!/usr/bin/env bash
# Render every explainer scene (project × scene) to a 1920×1080 PNG via headless Chrome.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT="exp"; mkdir -p "$OUT"
SCENES=(problem product pipeline safety handoff)
PROJECTS=(conduct waybill helm)
for P in "${PROJECTS[@]}"; do
  for S in "${SCENES[@]}"; do
    "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
      --virtual-time-budget=4000 --window-size=1920,1080 \
      --screenshot="$OUT/${P}_${S}.png" \
      "file://$(pwd)/explainer.html?project=${P}&scene=${S}" >/dev/null 2>&1
    echo "  rendered ${P}_${S}.png"
  done
done
echo "DONE → videos/brand/$OUT/"
