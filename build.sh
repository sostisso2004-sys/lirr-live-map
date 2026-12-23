#!/usr/bin/env bash
# Cloudflare runs this before each deploy. The finished site goes to site/.
set -euo pipefail
cd "$(dirname "$0")"
python3 map/build.py
rm -rf site && mkdir site
mv map/lirr-live-map.html site/index.html
mv map/helicopter.html site/helicopter.html
cp -r static/. site/
