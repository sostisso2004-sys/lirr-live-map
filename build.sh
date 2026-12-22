#!/usr/bin/env bash
# Cloudflare Pages runs this. The finished site goes to site/.
set -euo pipefail
cd "$(dirname "$0")"
python3 map/build.py
rm -rf site && mkdir site
mv map/lirr-live-map.html site/index.html
cp static/_routes.json site/
