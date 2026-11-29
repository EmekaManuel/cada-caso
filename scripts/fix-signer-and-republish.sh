#!/usr/bin/env bash
# Re-approve the deployer wallet as publisher "Cada Caso", then republish the fixed web app to DeWEB.
# You sign with your own keystores; passwords go to temporary files that are deleted on exit, never to disk elsewhere.
# Cost at 0.02 gwei: about 0.000004 OKB (2 registry transactions) + about 0.0025 OKB (about 22 site transactions).
# Both are signed by the admin wallet: it is the registry admin and owns host circuit #1, so the site container.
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

ADMIN_PW=$(mktemp); chmod 600 "$ADMIN_PW"
trap 'rm -f "$ADMIN_PW"' EXIT
read -rs -p "Password for keystore 'admin': " p; echo; printf '%s' "$p" > "$ADMIN_PW"; unset p

echo "== Checks (read-only)"
[ "$(cast wallet address --account admin --password-file "$ADMIN_PW")" = "$ADMIN" ] || die "keystore 'admin' is not $ADMIN"
[ "$(cast call $CONTAINER 'owner()(address)' --rpc-url $RPC)" = "$ADMIN" ] || die "site container owner is not $ADMIN"
[ "$(cast call $REG 'admin()(address)' --rpc-url $RPC)" = "$ADMIN" ] || die "registry admin is not $ADMIN"
GAS=$(cast gas-price --rpc-url $RPC); [ "$GAS" -le "$MAX_GAS_WEI" ] || die "gas price $GAS wei is unusually high"
IDENT=$(cast call $REG 'identityOf(address)((string,string,string,uint8))' $DEP --rpc-url $RPC)
echo "   admin keystore, registry admin, container owner OK; gas $GAS wei"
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
SITE_COST=$(awk -v n="$SITE_TXS" -v g="$GAS" 'BEGIN { printf "%.4f", n * 5700000 * g / 1e18 }' </dev/null)
echo "  2. admin:    $SITE_TXS site transactions to container $CONTAINER   about $SITE_COST OKB"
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
  -- --account admin --from $ADMIN --password-file "$ADMIN_PW"
AFTER=$(node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run | tail -1)
echo "   $AFTER"
echo "$AFTER" | grep -q ' 0 transactions' || die "files still differ from the build; rerun this script to resume"

echo
echo "Done. Open https://1-2-426.tapekit.org/ : a rule should read 'Published by $NAME. Not certified by a lawyer.'"
echo "with the 'Draft rule, not reviewed by a lawyer' label, and sell a record, not a certificate."
