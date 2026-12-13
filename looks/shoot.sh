#!/bin/bash
# Takes the G1 pictures of the looks with headless Chrome. No build step, no Node.
#   looks/shoot.sh            all three directions
#   looks/shoot.sh a          only direction a
# Per direction it writes looks/shots/<x>-desktop.png (1440 wide, hero + course block),
# <x>-phone.png (375 wide at 2x) and <x>-motion-1..3.png (1440x900, from looks/<x>/motion.txt:
# one URL query per line, see looks/shared/shot.js).
# It starts its own python3 http.server on a free port and a throwaway Chrome profile, and removes both.
set -euo pipefail

LOOKS="$(cd "$(dirname "$0")" && pwd)"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT="$LOOKS/shots"
mkdir -p "$OUT"
PROFILE="$(mktemp -d "${TMPDIR:-/tmp}/ridex-shot-XXXXXX")"
PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')"

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$LOOKS" >/dev/null 2>&1 &
SERVER=$!
cleanup() { kill "$SERVER" 2>/dev/null || true; rm -rf "$PROFILE"; }
trap cleanup EXIT
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.1; done

chrome() { # extra args...
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
    --disable-extensions --mute-audio --user-data-dir="$PROFILE" --run-all-compositor-stages-before-draw \
    --virtual-time-budget=9000 "$@" 2>/dev/null
}

height() { # width url -> page height in CSS px
  local h
  h="$(chrome --window-size="$1,900" --dump-dom "$2" | grep -o 'data-h="[0-9]*"' | head -1 | grep -o '[0-9]*' || true)"
  echo "${h:-2400}"
}

shot() { # file width height scale url
  chrome --window-size="$2,$3" --force-device-scale-factor="$4" --screenshot="$1" "$5" >/dev/null
  echo "  $(basename "$1")  ${2}x${3} @${4}x"
}

enc() { python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"; }

phone() { # file page-path
  # Headless Chrome will not lay out a window under ~500 px wide: render the page in a 375 px iframe drawn 2x larger.
  local frame="http://127.0.0.1:$PORT/shared/frame.html?w=375&s=2" h
  h="$(height 750 "$frame&h=760&src=$(enc "$2?still&vh=760&measure")")"
  [ "$h" -gt 9000 ] && h=9000
  chrome --window-size="750,$((h * 2))" --force-device-scale-factor=1 --screenshot="$1" "$frame&h=$h&src=$(enc "$2?still&vh=760")" >/dev/null
  echo "  $(basename "$1")  375x${h} @2x"
}

for x in ${1:-a b c}; do
  base="http://127.0.0.1:$PORT/$x/index.html"
  [ -f "$LOOKS/$x/index.html" ] || { echo "skip $x: no $x/index.html"; continue; }
  echo "direction $x"
  h="$(height 1440 "$base?still&vh=900&measure")"
  [ "$h" -gt 7000 ] && h=7000
  shot "$OUT/$x-desktop.png" 1440 "$h" 1 "$base?still&vh=900"
  phone "$OUT/$x-phone.png" "/$x/index.html"
  n=0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%%#*}"; line="$(echo "$line" | xargs)"
    [ -z "$line" ] && continue
    n=$((n + 1))
    shot "$OUT/$x-motion-$n.png" 1440 900 1 "$base?$line"
  done < "$LOOKS/$x/motion.txt"
done
