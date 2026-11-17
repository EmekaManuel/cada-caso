#!/usr/bin/env bash
# Create the permanent Cada Caso processor on X Layer MAINNET.
# Signs using your Foundry keystore (deployer).
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
RPC=${RPC:-https://rpc.xlayer.tech}
F=0x1f09DAeFA827f02CBb40967cc91b259763760761
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952
ACCOUNT=${ACCOUNT:-deployer}
ADDR=${ADDR:-0xefC401011f9F52aBea61540D887411E497F394DF}

. "$ROOT/scripts/processor-params.env"

echo "=== Preflight check ==="
[ "$(cast chain-id --rpc-url $RPC)" = 196 ] || { echo "STOP: not X Layer"; exit 1; }
LIVE_BEM=$(cast call $F 'bem()(address)' --rpc-url $RPC)
[ "$(echo $LIVE_BEM | tr A-F a-f)" = "$(echo $BEM | tr A-F a-f)" ] || { echo "STOP: factory BEM mismatch"; exit 1; }

DFEE=$(cast call $F 'deployFee()(uint256)' --rpc-url $RPC | awk '{print $1}')
echo "deployFee: $DFEE base units (0.1 BEM)"

ALLOWANCE=$(cast call $BEM 'allowance(address,address)(uint256)' $ADDR $F --rpc-url $RPC | awk '{print $1}')
if [ "$ALLOWANCE" -lt "$DFEE" ]; then
  echo "Approving 0.1 BEM for the factory..."
  cast send $BEM "approve(address,uint256)" $F $DFEE --account $ACCOUNT --rpc-url $RPC
fi

PNUM=$(cast call $F 'cpuCount()(uint256)' --rpc-url $RPC | awk '{print $1}')
echo "Current processor count before creation (this will be PNUM): $PNUM"
echo "Creating processor \"$NAME\" ($SYMBOL), supply $SUPPLY, mint price $PRICE..."

R=$(cast send $F "createCPU(string,string,string,uint256,uint256)" \
  "$NAME" "$SYMBOL" "$STORY" $SUPPLY $PRICE \
  --account $ACCOUNT \
  --rpc-url $RPC \
  --json)

read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"

echo ""
echo "=== PROCESSOR CREATED SUCCESSFULLY ==="
echo "Processor Number: $PNUM"
echo "Circuits (CPU):   $CIRC"
echo "Transistors:      $TRAN"

# Verify against factory cpuAt
ONCHAIN_CIRC=$(cast call $F 'cpuAt(uint256)(address)' $PNUM --rpc-url $RPC | awk '{print $1}')
[ "$(echo $ONCHAIN_CIRC | tr A-F a-f)" = "$(echo $CIRC | tr A-F a-f)" ] || { echo "ERROR: cpuAt($PNUM) does not match receipt"; exit 1; }

echo "Verified on chain: cpuAt($PNUM) == $CIRC"
echo "PROCESSOR_NUMBER=$PNUM" >> .env
echo "PROCESSOR=$CIRC" >> .env
echo "TRANSISTORS=$TRAN" >> .env
echo "Saved to .env."

