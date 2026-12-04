#!/usr/bin/env bash
# After a deploy: is the build that was tested the one being served? (deploy-pages.yml, job `live`)
#   scripts/post-deploy-smoke.sh <tested build dir> [origin]
# Waits (up to ~6 min, the CDN) for the live index.html to be the tested one byte for byte, then
# asks for every frozen URL, the admin page and every script/style/sound the index names.
# Read-only: GET and HEAD, no counter, no form.
set -euo pipefail
dir="${1:?build dir}"; origin="${2:-https://eungarage.com}"
for i in $(seq 1 36); do
  if curl -fsS "$origin/?smoke=$(date +%s)" -o /tmp/live-index.html && cmp -s /tmp/live-index.html "$dir/index.html"; then
    echo "live index.html = tested build (try $i)"; break
  fi
  [ "$i" = 36 ] && { echo "::error::$origin still serves another index.html after 6 minutes"; exit 1; }
  sleep 10
done
fail=0
for p in / privacy.html terms.html support.html account-deletion.html community-guidelines.html admin.html radio.html arcade.html robots.txt sitemap.xml manifest.webmanifest; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$origin/${p#/}")
  [ "$code" = 200 ] || { echo "::error::$p → $code"; fail=1; }
done
for a in $(grep -oE '(src|href)="/assets/[^"]+"' "$dir/index.html" | sed -E 's/^(src|href)="//; s/"$//' | sort -u); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$origin$a")
  [ "$code" = 200 ] || { echo "::error::$a → $code"; fail=1; }
done
for m in "$dir"/assets/audio/music/*.m4a; do
  a="/assets/audio/music/$(basename "$m")"
  code=$(curl -s -o /dev/null -w '%{http_code}' -I "$origin$a")
  [ "$code" = 200 ] || { echo "::error::$a → $code"; fail=1; }
done
[ "$fail" = 0 ] && echo "live: every page, asset and song answers 200"
exit "$fail"
