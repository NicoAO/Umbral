#!/usr/bin/env bash
# Umbral image pipeline.
# Converts every photo in img/ to WebP in img/webp/ (max 2400px wide, ~300KB),
# and builds the Open Graph card img/og.jpg (1200x630) from estates-olives.
#
# Uses ImageMagick when available; otherwise falls back to Python + Pillow.
# Usage: bash scripts/optimize.sh

set -euo pipefail
cd "$(dirname "$0")/.."

SRC=img
OUT=img/webp
MAX_W=2400
TARGET_KB=300
OG_SRC="$SRC/estates-olives.jpg"

mkdir -p "$OUT"
shopt -s nullglob nocaseglob

IM=""
if command -v magick >/dev/null 2>&1; then IM="magick"
# (Windows ships an unrelated convert.exe, so check that it really is ImageMagick)
elif convert -version 2>/dev/null | grep -q ImageMagick; then IM="convert"
fi

pillow() {
  python - "$@" <<'PY'
import sys, io
from PIL import Image, ImageOps
mode = sys.argv[1]
src, out = sys.argv[2], sys.argv[3]
im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
if mode == "webp":
    max_w, target = int(sys.argv[4]), int(sys.argv[5]) * 1024
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    q = 88
    while True:
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= target or q <= 50:
            break
        q -= 4
    open(out, "wb").write(buf.getvalue())
else:  # og card: cover-crop to 1200x630
    im = ImageOps.fit(im, (1200, 630), Image.LANCZOS, centering=(0.55, 0.5))
    im.save(out, "JPEG", quality=84, optimize=True, progressive=True)
PY
}

for f in "$SRC"/*.jpg "$SRC"/*.jpeg "$SRC"/*.png "$SRC"/*.webp; do
  name=$(basename "${f%.*}")
  out="$OUT/$name.webp"
  if [ -n "$IM" ]; then
    "$IM" "$f" -auto-orient -strip -resize "${MAX_W}x>" \
      -quality 88 -define webp:method=6 -define "webp:target-size=$((TARGET_KB * 1024))" "$out"
  else
    pillow webp "$f" "$out" "$MAX_W" "$TARGET_KB"
  fi
  printf '%-42s -> %s (%s KB)\n' "$f" "$out" "$(( $(wc -c < "$out") / 1024 ))"
done

if [ -f "$OG_SRC" ]; then
  if [ -n "$IM" ]; then
    "$IM" "$OG_SRC" -auto-orient -strip -resize '1200x630^' -gravity center -extent 1200x630 -quality 84 img/og.jpg
  else
    pillow og "$OG_SRC" img/og.jpg
  fi
  echo "og card -> img/og.jpg"
fi
