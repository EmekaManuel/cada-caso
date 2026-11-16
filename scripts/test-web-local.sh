#!/usr/bin/env bash
# Run regression fixtures with an isolated configuration; the browsing demo is never overwritten.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
WEB_FIXTURE_CONFIG=$(mktemp "${TMPDIR:-/tmp}/cada-caso-web-config.XXXXXX")
export WEB_FIXTURE_CONFIG
trap 'rm -f "$WEB_FIXTURE_CONFIG"' EXIT
bash scripts/web-fixture.sh
node web/test-model.ts
node web/test-i18n.ts
node --test web/test-server.test.mjs
for program in web/test-ui.mjs web/test-i18n-ui.mjs; do
  for mode in --tamper --drop-draft-label --no-wallet ''; do
    if [ -n "$mode" ]; then node "$program" "$mode" "$@"; else node "$program" "$@"; fi
  done
done
