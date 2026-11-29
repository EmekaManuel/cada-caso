#!/usr/bin/env bash
# Re-approve the deployer wallet as publisher "Cada Caso", then republish the fixed web app to DeWEB.
# You sign with your own keystores; passwords go to temporary files that are deleted on exit, never to disk elsewhere.
# Cost at 0.02 gwei: about 0.000004 OKB (admin, 2 transactions) + about 0.0024 OKB (deployer, about 22 transactions).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"

RPC=https://rpc.xlayer.tech
REG=0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a
ADMIN=0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6
DEP=0xefC401011f9F52aBea61540D887411E497F394DF
CONTAINER=0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a
NAME='Cada Caso'
MAX_GAS_WEI=200000000   # refuse above 0.2 gwei (10x today's price)
MAX_SITE_TXS=30         # refuse a republish larger than expected

die() { echo "STOPPED: $*" >&2; exit 1; }
command -v cast >/dev/null || die "cast (Foundry) is not installed"

ADMIN_PW=$(mktemp); DEP_PW=$(mktemp); chmod 600 "$ADMIN_PW" "$DEP_PW"
trap 'rm -f "$ADMIN_PW" "$DEP_PW"' EXIT
read -rs -p "Password for keystore 'admin': " p; echo; printf '%s' "$p" > "$ADMIN_PW"
read -rs -p "Password for keystore 'deployer': " p; echo; printf '%s' "$p" > "$DEP_PW"; unset p

echo "== Checks (read-only)"
[ "$(cast wallet address --account admin --password-file "$ADMIN_PW")" = "$ADMIN" ] || die "keystore 'admin' is not $ADMIN"
[ "$(cast wallet address --account deployer --password-file "$DEP_PW")" = "$DEP" ] || die "keystore 'deployer' is not $DEP"
[ "$(cast call $REG 'admin()(address)' --rpc-url $RPC)" = "$ADMIN" ] || die "registry admin is not $ADMIN"
GAS=$(cast gas-price --rpc-url $RPC); [ "$GAS" -le "$MAX_GAS_WEI" ] || die "gas price $GAS wei is unusually high"
IDENT=$(cast call $REG 'identityOf(address)((string,string,string,uint8))' $DEP --rpc-url $RPC)
echo "   keystores, registry admin OK; gas $GAS wei"
echo "   deployer identity now: $IDENT"

echo "== Building the web app and planning the republish"
node web/build.mjs >/dev/null
PLAN=$(node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run | tail -1)
echo "   $PLAN"
SITE_TXS=$(echo "$PLAN" | sed -E 's/.* ([0-9]+) transactions.*/\1/')
[ "$SITE_TXS" -le "$MAX_SITE_TXS" ] || die "republish needs $SITE_TXS transactions, more than expected"

STEP1=yes; [ "$IDENT" = "(\"$NAME\", \"\", \"\", 1)" ] && STEP1=no
echo
echo "About to send:"
[ $STEP1 = yes ] && echo "  1. admin:    revokeSigner($DEP), then approveSigner($DEP, Publisher, \"$NAME\", \"\", \"\")   about 0.000004 OKB" \
                 || echo "  1. (skipped: deployer is already publisher \"$NAME\")"
SITE_COST=$(awk -v n="$SITE_TXS" -v g="$GAS" 'BEGIN { printf "%.4f", n * 5400000 * g / 1e18 }' </dev/null)
echo "  2. deployer: $SITE_TXS site transactions to container $CONTAINER   about $SITE_COST OKB"
echo "The 22 drafts cannot be sold for the seconds between the revoke and the approve."
echo "The site may not load for the few minutes the upload takes."
read -r -p "Type SEND to continue: " ok; [ "$ok" = SEND ] || die "not confirmed; nothing sent"

if [ $STEP1 = yes ]; then
  echo "== 1. Signer fix"
  cast send $REG 'revokeSigner(address)' $DEP --account admin --password-file "$ADMIN_PW" --rpc-url $RPC >/dev/null
  cast send $REG 'approveSigner(address,uint8,string,string,string)' $DEP 1 "$NAME" '' '' \
    --account admin --password-file "$ADMIN_PW" --rpc-url $RPC >/dev/null
  NOW=$(cast call $REG 'identityOf(address)((string,string,string,uint8))' $DEP --rpc-url $RPC)
  [ "$NOW" = "(\"$NAME\", \"\", \"\", 1)" ] || die "identity after approve is $NOW"
  [ "$(cast call $REG 'isApproved(address)(bool)' $DEP --rpc-url $RPC)" = true ] || die "deployer is not approved"
  echo "   OK: $NOW, approved"
fi

echo "== 2. Republishing the site"
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC \
  -- --account deployer --from $DEP --password-file "$DEP_PW"
AFTER=$(node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run | tail -1)
echo "   $AFTER"
echo "$AFTER" | grep -q ' 0 transactions' || die "files still differ from the build; rerun this script to resume"

echo
echo "Done. Open https://1-2-426.tapekit.org/ : a rule should read 'Published by $NAME. Not certified by a lawyer.'"
echo "with the 'Draft rule, not reviewed by a lawyer' label, and sell a record, not a certificate."
