#!/usr/bin/env bash
# Local preview of the lawyer-reviewed rules on a fork of live X Layer. Nothing is sent to mainnet.
#   ./scripts/preview-reviewed.sh      then open http://localhost:8081/   (Ctrl-C stops everything)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8595; RPC=http://127.0.0.1:$PORT
command -v anvil >/dev/null || { echo "anvil (Foundry) is not installed"; exit 1; }
if cast block-number --rpc-url $RPC >/dev/null 2>&1; then echo "Port $PORT is already in use; stop the old preview first."; exit 1; fi

echo "== Building the reviewed rules and the web app"
node scripts/build-reviewed-batch.ts | tail -1
node web/build.mjs >/dev/null

echo "== Starting a local fork of X Layer (latest block)"
anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --host 127.0.0.1 --silent >build/preview-anvil.log 2>&1 &
ANVIL=$!; trap 'kill $ANVIL 2>/dev/null' EXIT
for i in $(seq 1 60); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done

echo "== Publishing the reviewed rules on the fork"
PREVIEW_RPC=$RPC node scripts/preview-reviewed-fork.ts

echo "== Serving http://localhost:8081/  (Ctrl-C to stop)"
node --input-type=module -e "import { serveBuild } from './web/test-server.mjs'; await serveBuild('build/preview-reviewed/site', undefined, { port: 8081 }); setInterval(() => {}, 60000);"
