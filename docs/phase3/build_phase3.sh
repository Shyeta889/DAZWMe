#!/usr/bin/env bash
# Build the Phase 3 submission zip.
#
# Usage (from anywhere; needs `zip` and `pandoc`):
#     bash docs/phase3/build_phase3.sh
#
# Writes front-end/DAZWMe-Phase3.zip, so it can be downloaded from the site at /DAZWMe-Phase3.zip.
# The zip has three folders that match the assignment:
#   1-Source-Code/  the live app's source (no node_modules, no old Python prototype)
#   2-Report/       the report as Word (.docx) and Markdown
#   3-Video/        a scene-by-scene script for recording the demo video
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HERE="$ROOT/docs/phase3"
OUT="$ROOT/front-end/DAZWMe-Phase3.zip"
STAGE="$(mktemp -d)"
PKG="$STAGE/DAZWMe-Phase3"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$PKG/1-Source-Code" "$PKG/2-Report" "$PKG/3-Video"

# 1. Source code
SRC=(
  front-end/index.html front-end/style.css front-end/script.js
  netlify/server/index.ts
  netlify/database/migrations
  db/schema.ts db/index.ts
  sample_data empty_templates
  netlify.toml package.json package-lock.json tsconfig.json drizzle.config.ts README.md
)
(cd "$ROOT" && cp -R --parents "${SRC[@]}" "$PKG/1-Source-Code/")

# 2. Report, 3. Video script
pandoc "$HERE/report.md" -o "$PKG/2-Report/DAZWMe-Phase3-Report.docx"
cp "$HERE/report.md" "$PKG/2-Report/DAZWMe-Phase3-Report.md"
pandoc "$HERE/video-script.md" -o "$PKG/3-Video/Video-Recording-Script.docx"

cat > "$PKG/README.txt" <<'TXT'
DAZWMe - Phase 3 submission
===========================

Live site (bonus: hosted online on Netlify): https://dazwme-b4rr.netlify.app

1-Source-Code/  Website source code connected to the Phase 2 database
                - front-end/        HTML, CSS (responsive design) and JavaScript
                - netlify/server/   API: search, add and delete operations (SQL)
                - db/               database tables and connection
                - netlify/database/migrations/  SQL that creates and fills the database
2-Report/       Report on the database design, webpage, responsive design and the database connection
3-Video/        Script for the recorded demo. Record your screen following it and add the video
                file to this folder (or submit its link) before handing in.
TXT

rm -f "$OUT"
(cd "$STAGE" && zip -qr "$OUT" DAZWMe-Phase3 -x '*.DS_Store')
echo "Wrote $OUT"
