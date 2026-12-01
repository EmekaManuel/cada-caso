#!/usr/bin/env bash
# Publish the lawyer-reviewed rules on X Layer MAINNET and upload the site. Run it yourself, in your own terminal.
#   ./scripts/publish-reviewed-mainnet.sh ng-2026-12 [--plan]   the second batch; without a batch name, the first (ng-2026-11)
#   ./scripts/publish-reviewed-mainnet.sh --plan     shows the calls and cost; asks for no password, sends nothing
#   ./scripts/publish-reviewed-mainnet.sh            the same, then asks for both keystore passwords and the word SIGN
# If it stops for any reason, run it again: it reads the chain and continues without paying twice.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
unset PUB_RPC PUB_MODE STOP_AFTER PUB_BATCH
PUB_BATCH=ng-2026-11
case "${1:-}" in ng-2026-11|ng-2026-12) PUB_BATCH=$1; shift;; --plan|'') ;; *) echo "unknown option: $1" >&2; exit 2;; esac
case "${1:-}" in --plan|'') ;; *) echo "unknown option: $1" >&2; exit 2;; esac
export PUB_BATCH
die() { echo "STOPPED: $*" >&2; exit 1; }
command -v cast >/dev/null || die "cast (Foundry) is not installed"
LOCK=build/publish-reviewed.lock; mkdir -p build
mkdir "$LOCK" 2>/dev/null || die "another run is in progress (if not, remove the folder $LOCK)"
DEP_PW_FILE=; ADMIN_PW_FILE=
cleanup() { rm -f ${DEP_PW_FILE:+"$DEP_PW_FILE"} ${ADMIN_PW_FILE:+"$ADMIN_PW_FILE"}; rmdir "$LOCK" 2>/dev/null || true; }
trap cleanup EXIT; trap 'exit 130' INT TERM

echo "== Building the rules and the site"
node scripts/build-reviewed-batch.ts rules/reviewed/$PUB_BATCH build/reviewed-$PUB_BATCH >/dev/null
node web/build.mjs >/dev/null
echo "== Checking the chain (read-only; takes a minute)"
PLAN=$(node scripts/publish-reviewed.ts plan) || { echo "$PLAN"; exit 1; }
echo "$PLAN"
[ "${1:-}" = --plan ] && exit 0
case "$PLAN" in *"NOTHING TO DO"*) exit 0;; esac

umask 077
DEP_PW_FILE=$(mktemp); ADMIN_PW_FILE=$(mktemp); export DEP_PW_FILE ADMIN_PW_FILE
read -rs -p "Password for keystore 'deployer': " p; echo; printf '%s' "$p" > "$DEP_PW_FILE"
read -rs -p "Password for keystore 'admin': " p; echo; printf '%s' "$p" > "$ADMIN_PW_FILE"; unset p
[ "$(cast wallet address --account deployer --password-file "$DEP_PW_FILE")" = 0xefC401011f9F52aBea61540D887411E497F394DF ] || die "wrong password or wrong 'deployer' keystore"
[ "$(cast wallet address --account admin --password-file "$ADMIN_PW_FILE")" = 0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6 ] || die "wrong password or wrong 'admin' keystore"
echo
echo "Typing SIGN signs every rule hash listed above as publisher 'Cada Caso' and sends the transactions."
read -r -p "Type SIGN to continue: " ok; [ "$ok" = SIGN ] || die "not confirmed; nothing sent"
node scripts/publish-reviewed.ts run
