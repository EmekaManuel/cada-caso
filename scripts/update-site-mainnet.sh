#!/usr/bin/env bash
# Upload changed site files to DeWEB on X Layer MAINNET, and nothing else (no domain payment, no registry change).
#   ./scripts/update-site-mainnet.sh --plan   shows the files and cost; asks for no password, sends nothing
#   ./scripts/update-site-mainnet.sh          the same, then asks for the admin keystore password and the word UPLOAD
# If it stops, run it again: files already on chain are skipped, but a half-uploaded file starts again.
# Until app.js is complete the site does not load (a few minutes).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
RPC=https://rpc.xlayer.tech
ADMIN=0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6
CONTAINER=0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a
GAS_PER_TX=5700000; MAX_GAS_WEI=200000000; MAX_SITE_TXS=30
die() { echo "STOPPED: $*" >&2; exit 1; }
case "${1:-}" in --plan|'') ;; *) echo "unknown option: $1" >&2; exit 2;; esac
command -v cast >/dev/null || die "cast (Foundry) is not installed"
plan() { node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run; }
txs() { echo "$1" | tail -1 | sed -E 's/.* ([0-9]+) transactions.*/\1/'; }

node web/build.mjs >/dev/null
# never publish a local-fork configuration
node -e 'const c=JSON.parse(require("fs").readFileSync("web/dist/config.json","utf8"));if(c.chainId!==196||c.working||c.rpcs.some((r)=>!r.startsWith("https://")))process.exit(1)' || die "web/dist/config.json is not the mainnet configuration"
[ "$(cast call $CONTAINER 'owner()(address)' --rpc-url $RPC)" = "$ADMIN" ] || die "the site container is not owned by admin"
GAS=$(cast gas-price --rpc-url $RPC); [ "$GAS" -le "$MAX_GAS_WEI" ] || die "gas price $GAS wei is unusually high"
PLAN=$(plan); echo "$PLAN" | grep -v '^  keep' || true
N=$(txs "$PLAN"); [ "$N" -le "$MAX_SITE_TXS" ] || die "$N transactions is more than expected"
[ "$N" -gt 0 ] || { echo "NOTHING TO DO"; exit 0; }
BAL=$(cast balance $ADMIN --rpc-url $RPC); COST=$((N * GAS_PER_TX * GAS))
echo "Most this can cost: $(cast from-wei $COST) OKB in $N transactions. admin has $(cast from-wei $BAL) OKB."
[ "$(cast nonce $ADMIN --rpc-url $RPC)" = "$(cast nonce $ADMIN --block pending --rpc-url $RPC)" ] || die "admin has a pending transaction; wait and run again"
[ "$BAL" -ge "$COST" ] || die "admin does not hold enough OKB"
[ "${1:-}" = --plan ] && { echo "PLAN OK"; exit 0; }

umask 077; PW=$(mktemp); trap 'rm -f "$PW"' EXIT; trap 'exit 130' INT TERM
read -rs -p "Password for keystore 'admin': " p; echo; printf '%s' "$p" > "$PW"; unset p
[ "$(cast wallet address --account admin --password-file "$PW")" = "$ADMIN" ] || die "wrong password or wrong 'admin' keystore"
read -r -p "Type UPLOAD to continue: " ok; [ "$ok" = UPLOAD ] || die "not confirmed; nothing sent"
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --account admin --from $ADMIN --password-file "$PW" | grep -v '^  keep'
for i in 1 2 3 4 5 6; do
  [ "$(txs "$(plan)")" = 0 ] && { echo "UPLOADED. admin has $(cast balance $ADMIN --ether --rpc-url $RPC) OKB left."; exit 0; }
  sleep 5
done
die "the chain does not show every file yet; wait a minute and run --plan"
