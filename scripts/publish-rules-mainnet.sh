#!/usr/bin/env bash
# Stage 3B: Tape out, sign, register, and set price for the 22 legal draft rules on X Layer MAINNET.
# Resumable: records every completed rule in build/published-rules-mainnet.jsonl.
set -eu
set -o pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
set -a; source .env; set +a
RPC=${RPC:-https://rpc.xlayer.tech}
ACCOUNT=${ACCOUNT:-deployer}
ADDR=${ADDR:-$DEPLOYER}
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952

PW_FILE="${PW_FILE:-$(mktemp)}"
if [ ! -s "$PW_FILE" ]; then
  read -s -p "Enter keystore password for '$ACCOUNT': " PASS_INPUT
  echo ""
  echo -n "$PASS_INPUT" > "$PW_FILE"
  trap 'rm -f "$PW_FILE"' EXIT
fi

TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)")
TFEE=$(cast call $PROCESSOR 'TAPEOUT_FEE()(uint256)' --rpc-url $RPC | awk '{print $1}')
MIN_PRICE=$(cast call $DESK 'minPrice()(uint256)' --rpc-url $RPC | awk '{print $1}')

mkdir -p build web/dist/docs
STATE_FILE="build/published-rules-mainnet.jsonl"
touch "$STATE_FILE"

# Build rule list: NDPC, Lagos, then the 20 batch rules
declare -a RULES
RULES+=("build/ndpc-registration-nigeria")
RULES+=("build/notice-to-quit-lagos")

if [ ! -f "build/ng-common-2026/order.txt" ]; then
  node -e 'const b=JSON.parse(require("fs").readFileSync("build/ng-common-2026/batch.json"));require("fs").writeFileSync("build/ng-common-2026/order.txt", b.rules.map(r=>"build/ng-common-2026/"+r.id).join("\n")+"\n")'
fi
while IFS= read -r line; do
  [ -n "$line" ] && RULES+=("$line")
done < "build/ng-common-2026/order.txt"

TOTAL=${#RULES[@]}
echo "Total legal rules to publish: $TOTAL"

echo ""
echo "You are about to publish and register $TOTAL draft rules on X Layer mainnet as publisher 'Orafu Benedict'."
read -r -p "Type SIGN to confirm and begin publishing: " CONFIRM_SIGN
if [ "$CONFIRM_SIGN" != "SIGN" ]; then
  echo "Aborted: you must type SIGN to confirm."
  exit 1
fi

INDEX=0
for DIR in "${RULES[@]}"; do
  INDEX=$((INDEX + 1))
  ID=$(basename "$DIR")
  
  if grep -q "\"id\":\"$ID\"" "$STATE_FILE" 2>/dev/null; then
    echo "[$INDEX/$TOTAL] Already published: $ID (skipping)"
    continue
  fi

  echo ""
  echo "============================================================"
  echo "[$INDEX/$TOTAL] Publishing rule: $ID"
  echo "============================================================"

  # Read rule metadata
  read G NI NO NL RULE_HASH <<< "$(node -e 'const m=require("./"+process.argv[1]+"/compiled.json");process.stdout.write([m.stats.gates,m.nIn,m.nOut,m.netlist,m.ruleHash].join(" "))' "$DIR")"
  echo "Gates: $G | Inputs: $NI | Outputs: $NO | Hash: $RULE_HASH"

  # Check if circuit is already taped out on chain
  CID=""
  LAST_ID=$(cast call $PROCESSOR 'nextId()(uint256)' --rpc-url $RPC | awk '{print $1}')
  if [ "$LAST_ID" -ge 2 ]; then
    CHAIN_NL=$(cast call $PROCESSOR 'netlist(uint256)(bytes)' $LAST_ID --rpc-url $RPC 2>/dev/null || echo "")
    if [ "$(echo $CHAIN_NL | tr A-F a-f)" = "$(echo $NL | tr A-F a-f)" ]; then
      echo "Circuit already taped out on chain as #$LAST_ID (reusing)"
      CID=$LAST_ID
    fi
  fi

  if [ -z "$CID" ]; then
    # Ensure sufficient BEM allowance on transistors contract
    COST=$((G * 500000 + 1000000))
    ALLOWANCE=$(cast call $BEM 'allowance(address,address)(uint256)' $ADDR $TRANSISTORS --rpc-url $RPC | awk '{print $1}')
    if [ "$ALLOWANCE" -lt "$COST" ]; then
      echo "Replenishing BEM allowance on transistors contract..."
      cast send $BEM "approve(address,uint256)" $TRANSISTORS 1000000000 --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC
    fi

    # 1. Mint transistors
    echo "1. Minting $G NAND transistors..."
    cast send $TRANSISTORS "mint(uint256,uint256)" 0 $G --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC

    # 2. Tape out
    echo "2. Taping out circuit (0.0013 OKB fee)..."
    R=$(cast send $PROCESSOR "tapeout(bytes,uint32,uint32)" "$NL" "$NI" "$NO" --value "$TFEE" --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC --json)
    CID=$(echo "$R" | node spike/rcpt.mjs tapedout "$TOPIC")
    echo "Circuit taped out! ID: #$CID"

    # 3. Withdraw proceeds back to deployer
    echo "3. Withdrawing mint proceeds..."
    cast send $TRANSISTORS "withdraw()" --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC >/dev/null
  fi

  # 4. Sign the rule as Publisher
  echo "4. Generating and verifying signature..."
  EFF=$(cast block latest --field timestamp --rpc-url $RPC)
  SIGN_OUT="$DIR/mainnet-signoff.txt"
  
  printf 'SIGN\n' | node engine/signoff-cli.ts sign \
    --compiled "$DIR/compiled.json" \
    --doc "$DIR/certified-document.json" \
    --circuit "$CID" \
    --processor "$PROCESSOR" \
    --registry "$REGISTRY" \
    --rpc "$RPC" \
    --effective "$EFF" \
    --as publisher \
    --publish-draft \
    -- --account $ACCOUNT --password-file "$PW_FILE" > "$SIGN_OUT"

  cat "$SIGN_OUT"
  SIG=$(awk '/^signature /{print $2;exit}' "$SIGN_OUT")
  TUPLE=$(sed -n 's/^registerRule tuple //p' "$SIGN_OUT")
  CAP=$(awk '/^registerRule gasCap /{print $3;exit}' "$SIGN_OUT")

  # 5. Register on SignoffRegistry
  echo "5. Registering rule on SignoffRegistry..."
  cast send $REGISTRY 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' \
    "$TUPLE" "$ADDR" "$SIG" "$CAP" \
    --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC

  # 6. Set minimum price on CertificateDesk
  echo "6. Setting minimum record price (0.001 OKB)..."
  RID=$(cast call $REGISTRY 'ruleIdOf(address,uint256)(bytes32)' $PROCESSOR $CID --rpc-url $RPC | awk '{print $1}')
  cast send $DESK 'setPrice(bytes32,uint128)' "$RID" "$MIN_PRICE" --account $ACCOUNT --password-file "$PW_FILE" --rpc-url $RPC

  # 7. Copy certified document to web/dist/docs
  LOWER_HASH=$(echo "$RULE_HASH" | tr 'A-F' 'a-f')
  cp "$DIR/certified-document.json" "web/dist/docs/${LOWER_HASH}.json"

  # Record progress
  echo "{\"id\":\"$ID\",\"circuitId\":$CID,\"ruleId\":\"$RID\",\"ruleHash\":\"$RULE_HASH\"}" >> "$STATE_FILE"
  echo "SUCCESS: $ID is live on mainnet (Circuit #$CID, Rule ID $RID)"
done

echo ""
echo "=== ALL 22 LEGAL RULES SUCCESSFULLY PUBLISHED TO MAINNET ==="
