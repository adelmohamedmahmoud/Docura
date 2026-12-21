#!/bin/bash
# Renders one preview screen at a phone-sized window and saves it to shots/.
set -e
name="$1"; query="$2"; H="${3:-844}"
cd "$(dirname "$0")"
rm -f "/tmp/raw-$name.png"
google-chrome --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=390,$H --force-device-scale-factor=2 --virtual-time-budget=6000 \
  --screenshot="/tmp/raw-$name.png" "http://localhost:4173/?$query&cb=$RANDOM$RANDOM" > "/tmp/chrome-$name.log" 2>&1 || true
if [ ! -f "/tmp/raw-$name.png" ]; then echo "chrome produced no image for $name"; exit 1; fi
cp "/tmp/raw-$name.png" "shots/$name.png"
python3 -c "from PIL import Image; im=Image.open('shots/$name.png'); print('saved shots/$name.png', im.size)"
