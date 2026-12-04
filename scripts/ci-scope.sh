#!/usr/bin/env bash
# Which browser suites a change needs (.github/workflows/deploy-pages.yml, job `changes`).
#
# Never less than what the change can reach:
#   - anything that is not a pull request (main, the nightly, a manual run) → everything
#   - a pull request → everything, except that
#       · words only (docs/, a .md outside public/ and src/) need no browser
#       · a change to only the first edition's specs (e2e/*, playwright.config.ts) cannot reach
#         the 2.0 suite, and one to only the 2.0 specs (e2e/v2/*, playwright.v2.config.ts) cannot
#         reach the first edition's — the two share no file (no import crosses e2e/ ↔ e2e/v2/)
#   - the site's code, its pictures and sounds, the build, the scripts, the workflow, the
#     packages: both suites, always
# lint, typecheck, unit tests, the builds and every scan run on every change regardless.
set -euo pipefail
out="${GITHUB_OUTPUT:-/dev/stdout}"
if [ "${EVENT:-}" != "pull_request" ]; then
  echo "scope: ${EVENT:-?} → full"
  { echo "e2e=true"; echo "e2e_v2=true"; } >> "$out"
  exit 0
fi
# Fail closed: if the list of changed files cannot be had, or is empty, run everything.
if ! files=$(git diff --name-only "${BASE:?}"..."${HEAD:?}") || [ -z "$files" ]; then
  echo "scope: changed files unknown → full"
  { echo "e2e=true"; echo "e2e_v2=true"; } >> "$out"
  exit 0
fi
e2e=false; v2=false
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    public/*|src/*) e2e=true; v2=true ;;
    docs/*|*.md) ;;
    e2e/v2/*|playwright.v2.config.ts) v2=true ;;
    e2e/*|playwright.config.ts) e2e=true ;;
    *) e2e=true; v2=true ;;
  esac
  echo "  $f"
done <<< "$files"
echo "scope: first edition e2e=$e2e · 2.0 e2e=$v2"
{ echo "e2e=$e2e"; echo "e2e_v2=$v2"; } >> "$out"
