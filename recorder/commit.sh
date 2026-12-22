#!/usr/bin/env bash
# Saves new recordings to the repository. Does nothing when nothing changed.
set -euo pipefail
git add data
git diff --cached --quiet && { echo "Nothing new"; exit 0; }
git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit -qm "[CF-Pages-Skip] Record trains, $(TZ=America/New_York date '+%b %-d %-I:%M %p')"
for n in 1 2 3; do git push -q && exit 0; git pull -q --rebase; done
exit 1
