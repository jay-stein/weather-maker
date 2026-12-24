#!/bin/sh
# Makes next/, a copy of the page to try before it goes live. It reads the live site's data, so only the page and scripts are copied.
# Usage: build/preview.sh SITE OUT      (SITE is this folder, OUT the folder to write, such as ../live/next)
set -e
mkdir -p "$2"
for f in "$1"/*.js "$1"/index.html "$1"/guide.html; do
  sed -E "s#([\"'\`])(data|pdf)/#\1../\2/#g" "$f" > "$2/$(basename "$f")"
done
sed -i 's#<meta charset="utf-8">#<meta charset="utf-8"><meta name="robots" content="noindex">#; s#<header class="top">#<p style="margin:0;padding:8px 16px;background:\#ffd682;color:\#1c1010;font-size:15px;max-width:none;text-align:center">Preview of the new layout. <a style="color:\#1c1010" href="../">Go to the current site</a></p><header class="top">#' "$2/index.html"
