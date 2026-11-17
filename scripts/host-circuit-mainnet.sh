#!/usr/bin/env bash
# Stage 3A: Tape out the Site Host circuit (Circuit #1) and open its DeWEB container.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
set -a; source .env; set +a
RPC=${RPC:-https://rpc.xlayer.tech}
OPEN=0x536add8f30f03b69f6fbf29d425a816a0dc50106
ACCOUNT=${ACCOUNT:-deployer}
ADDR=${ADDR:-$DEPLOYER}

echo "=== Taping out Circuit #1 (Site Host) ==="
echo "Processor: $PROCESSOR"
echo "Transistors: $TRANSISTORS"

# 1. Approve transistors contract for BEM minting
echo "1. Checking BEM approval for transistors contract..."
ALLOWANCE=$(cast call 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952 'allowance(address,address)(uint256)' $ADDR $TRANSISTORS --rpc-url $RPC | awk '{print $1}')
if [ "$ALLOWANCE" -lt 100000000 ]; then
  echo "Approving 1.0 BEM to transistors contract for all minting calls..."
  cast send 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952 "approve(address,uint256)" $TRANSISTORS 100000000 --account $ACCOUNT --rpc-url $RPC
fi

# 2. Mint 6 NANDs
echo "2. Minting 6 NAND transistors for site host..."
cast send $TRANSISTORS "mint(uint256,uint256)" 0 6 --account $ACCOUNT --rpc-url $RPC

# 3. Tape out
echo "3. Taping out 6-gate host circuit..."
NL=$(node spike/toy.mjs | awk '/^netlist/{print $2}')
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)")
TFEE=$(cast call $PROCESSOR 'TAPEOUT_FEE()(uint256)' --rpc-url $RPC | awk '{print $1}')

R=$(cast send $PROCESSOR "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $TFEE --account $ACCOUNT --rpc-url $RPC --json)
ID=$(echo "$R" | node spike/rcpt.mjs tapedout $TOPIC)
echo "Taped out successfully! Circuit ID: #$ID"

# 4. Withdraw mint proceeds
echo "4. Withdrawing mint proceeds back to deployer..."
cast send $TRANSISTORS "withdraw()" --account $ACCOUNT --rpc-url $RPC

# 5. Get container address
CONTAINER=$(cast call $OPEN 'accountOf(address,uint256)(address)' $PROCESSOR $ID --rpc-url $RPC | awk '{print $1}')
echo "Container address for Circuit #$ID: $CONTAINER"

# 6. Open container
echo "5. Opening container (costs 0.08 OKB)..."
OFEE=$(cast call $OPEN 'FEE()(uint256)' --rpc-url $RPC | awk '{print $1}')
cast send $OPEN "open(address,uint256)" $PROCESSOR $ID --value $OFEE --account $ACCOUNT --rpc-url $RPC

echo ""
echo "=== SITE HOST CIRCUIT & CONTAINER READY ==="
echo "Circuit ID:        #$ID"
echo "Container Address: $CONTAINER"
echo "Gateway URL will be: https://$ID-2-$PROCESSOR_NUMBER.tapekit.org/"

echo "HOST_CIRCUIT_ID=$ID" >> .env
echo "CONTAINER=$CONTAINER" >> .env

