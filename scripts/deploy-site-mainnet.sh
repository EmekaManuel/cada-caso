#!/usr/bin/env bash
# Stage 4: Publish web/dist to the on-chain container, activate the domain name, and verify on-chain.
set -eu
set -o pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
set -a; source .env; set +a
RPC=${RPC:-https://rpc.xlayer.tech}
ACCOUNT=${ACCOUNT:-deployer}
ADDR=${ADDR:-$DEPLOYER}
PNUM=${PROCESSOR_NUMBER:-426}
ID=${HOST_CIRCUIT_ID:-1}
CONTAINER=${CONTAINER:-0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a}
BIND=0x68809fd2fb343aa57d0aeb7f33defe477c9666f9

PW_FILE="${PW_FILE:-$(mktemp)}"
if [ ! -s "$PW_FILE" ]; then
  read -s -p "Enter keystore password for '$ACCOUNT': " PASS_INPUT
  echo ""
  echo -n "$PASS_INPUT" > "$PW_FILE"
  trap 'rm -f "$PW_FILE"' EXIT
fi

echo "=== STAGE 4: PUBLISHING DEWEB ON-CHAIN SITE ==="
echo "Processor:  #$PNUM ($PROCESSOR)"
echo "Host Circuit: #$ID"
echo "Container:  $CONTAINER"
echo "Gateway:    https://$ID-2-$PNUM.tapekit.org/"

# 1. Build and verify static assets
echo ""
echo "1. Building latest web bundle..."
node web/build.mjs

# 2. Upload files to container
echo ""
echo "2. Uploading files to on-chain container..."
node scripts/deweb-publish.mjs \
  --dir web/dist \
  --container "$CONTAINER" \
  --rpc "$RPC" \
  -- --account "$ACCOUNT" --from "$ADDR" --password-file "$PW_FILE"

# 3. Activate domain on DomainBinding
echo ""
echo "3. Activating domain name: $ID.2.$PNUM.tape..."
NAME="$ID.2.$PNUM.tape"
MONTHS=12
FEEM=$(cast call $BIND 'monthlyFee()(uint256)' --rpc-url $RPC | awk '{print $1}')
VALUE=$((MONTHS * FEEM))
echo "monthlyFee(): $FEEM wei | Total value for $MONTHS months: $VALUE wei"

cast send $BIND "bind(string,address,uint256)" "$NAME" "$CONTAINER" "$MONTHS" \
  --value "$VALUE" \
  --account "$ACCOUNT" \
  --password-file "$PW_FILE" \
  --rpc-url "$RPC"

echo "Domain successfully activated!"

# 4. Read back and verify files directly from X Layer
echo ""
echo "4. Running on-chain read-back verification (deweb-check)..."
node scripts/deweb-check.mjs --processor-number "$PNUM" --token-id "$ID" --rpc "$RPC" --dir web/dist

echo ""
echo "=== SITE IS LIVE ON-CHAIN! ==="
echo "URL: https://$ID-2-$PNUM.tapekit.org/"

