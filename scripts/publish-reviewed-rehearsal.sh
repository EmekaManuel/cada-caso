#!/usr/bin/env bash
# Rehearse scripts/publish-reviewed.ts on a local fork with the accounts' REAL balances, including crashes and resumes.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8596; export PUB_RPC=http://127.0.0.1:$PORT PUB_MODE=rehearsal
REG=0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a; ADMIN=0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6; DEP=0xefC401011f9F52aBea61540D887411E497F394DF
cast block-number --rpc-url $PUB_RPC >/dev/null 2>&1 && { echo "port $PORT is in use"; exit 1; }
for b in ng-2026-11 ng-2026-12; do node scripts/build-reviewed-batch.ts rules/reviewed/$b build/reviewed-$b >/dev/null; done; node web/build.mjs >/dev/null
anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --host 127.0.0.1 --silent --block-base-fee-per-gas 20000001 --disable-min-priority-fee >build/rehearsal-anvil.log 2>&1 &
ANVIL=$!; trap 'kill $ANVIL 2>/dev/null || true' EXIT
for i in $(seq 1 60); do cast block-number --rpc-url $PUB_RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $ADMIN $DEP; do cast rpc anvil_impersonateAccount $a --rpc-url $PUB_RPC >/dev/null; done
# A throwaway signer stands in for the owner's keystore; it is approved on the fork only.
KEY=$(cast keccak 'cada-caso local preview publisher'); S=$(cast wallet address --private-key $KEY)
cast send $REG 'approveSigner(address,uint8,string,string,string)' $S 1 'Cada Caso' '' '' --unlocked --from $ADMIN --rpc-url $PUB_RPC >/dev/null
echo '##### first batch, full run'; PUB_BATCH=ng-2026-11 node scripts/publish-reviewed.ts run
export PUB_BATCH=ng-2026-12
for stop in mint:1 tapeout:1 withdraw:1 registerRule:1 setPrice:1 supersede:1 mint:6; do
  echo "##### crash after $stop"
  if STOP_AFTER=$stop node scripts/publish-reviewed.ts run >build/rehearsal-$stop.log 2>&1; then echo "expected a crash"; exit 1; fi
  tail -1 build/rehearsal-$stop.log; grep -q 'simulated crash' build/rehearsal-$stop.log || { tail -20 build/rehearsal-$stop.log; exit 1; }
done
echo "##### full run"; node scripts/publish-reviewed.ts run
echo "##### rerun must do nothing"; node scripts/publish-reviewed.ts plan | tail -1
echo "circuits: $(cast call 0x804f00c9fdecbf32c38a73d6b304617d292dce0f 'nextId()(uint256)' --rpc-url $PUB_RPC)  rules: $(cast call $REG 'ruleCount()(uint256)' --rpc-url $PUB_RPC)"
