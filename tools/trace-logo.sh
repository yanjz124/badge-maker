#!/bin/bash
# Trace a raster logo to SVG: upscale 4x, threshold, potrace.
# Usage: tools/trace-logo.sh in.png out.svg   (needs ImageMagick and potrace)
set -e
in="$1"; out="$2"; tmp=$(mktemp -d)
convert "$in" -background white -alpha remove -alpha off -colorspace Gray -filter Lanczos -resize 400% -threshold 55% -trim +repage -bordercolor white -border 8 "$tmp/a.pbm"
potrace -s --tight -t 4 -a 1.1 -O 0.4 "$tmp/a.pbm" -o "$out"
rm -rf "$tmp"
