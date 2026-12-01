#!/usr/bin/env bash
# Post the Cada Caso bounty on TapeBounty from the Cada Caso publisher wallet (deployer). Run it in your own terminal.
#   ./scripts/bounty-cada-caso.sh --plan     shows the call and cost, sends nothing
#   ./scripts/bounty-cada-caso.sh            the same, asks for POST, then Foundry asks for your keystore password
set -euo pipefail
cd "$(dirname "$0")/.."
export RPC=${RPC:-https://rpc.xlayer.tech}; SIGN=${SIGN:---account deployer}
BOARD=0xF7Fb86f9A35b4c8de9cC3E7dc7496B0f1cd6465C; DEP=0xefC401011f9F52aBea61540D887411E497F394DF
REWARD=3500000000000000; DAYS=60; WINDOW=86400
die() { echo "STOPPED: $*" >&2; exit 1; }
[ "$(cast chain-id --rpc-url "$RPC")" = 196 ] || die "not X Layer"
node scripts/build-reviewed-batch.ts rules/reviewed/ng-2026-12 build/reviewed-ng-2026-12 >/dev/null
VARS=$(node scripts/bounty-cada-caso.mjs) || die "could not build the bounty"
eval "$VARS"
[ -z "$DUP" ] || die "this bounty is already posted as number $DUP"
[ "$(cast nonce $DEP --rpc-url "$RPC")" = "$(cast nonce $DEP --block pending --rpc-url "$RPC")" ] || die "a transaction is pending; wait and run again"
FEE=$(cast call $BOARD 'postingFee()(uint256)' --rpc-url "$RPC" | awk '{print $1}'); [ "$FEE" -le 1000000000000000 ] || die "posting fee is higher than expected"
GASP=$(cast gas-price --rpc-url "$RPC"); [ "$GASP" -le 200000000 ] || die "gas price is unusually high"
DEADLINE=$(( $(cast block latest --field timestamp --rpc-url "$RPC") + DAYS * 86400 )); VALUE=$((REWARD + FEE))
SIG='createBounty((address,uint96,uint8,uint8,uint8,uint32,uint32,uint64,string),bytes)'
P="(0x0000000000000000000000000000000000000000,$REWARD,6,6,1,47,$WINDOW,$DEADLINE,\"$META\")"
GAS=$(cast estimate $BOARD "$SIG" "$P" $TABLE --value $VALUE --from $DEP --rpc-url "$RPC") || die "the gas estimate failed (see the error above); nothing was sent"
echo "Board    $BOARD"
echo "From     $DEP (Cada Caso publisher)"
echo "Bounty   shrink circuit #6 (48 gates) to 47 or fewer; BEST_GATES; 64 rows; open $DAYS days"
awk -v r=$REWARD -v f=$FEE -v g=$GAS -v p=$GASP 'BEGIN { printf "Cost     %.4f OKB reward + %.4f posting fee + %.6f gas\n", r/1e18, f/1e18, g*p/1e18 }' </dev/null
[ "${1:-}" = --plan ] && { echo "PLAN OK"; exit 0; }
read -r -p "Type POST to continue: " ok; [ "$ok" = POST ] || die "not confirmed; nothing sent"
cast send $BOARD "$SIG" "$P" $TABLE --value $VALUE --from $DEP $SIGN --rpc-url "$RPC"
