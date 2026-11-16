#!/usr/bin/env bash
# A persistent full-catalog local demo, using only labelled test fixtures and throwaway keys.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
if [ ! -f build/ng-common-2026/batch.json ]; then node scripts/build-rule-batch.ts; fi
# Reuse a dedicated full-demo fork; regression tests use port8582 independently.
if ! node --input-type=module - <<'JS'
import fs from 'node:fs';
try {
  const cfg=JSON.parse(fs.readFileSync('build/ng-common-2026/demo-config.json','utf8'));
  if(cfg.rpcs[0]!=='http://127.0.0.1:8590'||!cfg.working) process.exit(1);
  const response=await fetch(cfg.rpcs[0],{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'web3_clientVersion',params:[]}),signal:AbortSignal.timeout(3000)});
  if(!/anvil|hardhat/i.test((await response.json()).result)) process.exit(1);
  fs.copyFileSync('build/ng-common-2026/demo-config.json','web/dist/config.json');
}catch{process.exit(1);}
JS
then
  if [ -f build/ng-common-2026/demo-state.json ] && [ -f build/ng-common-2026/demo-fork.json ]; then
    BLOCK=$(node -e 'const m=require("./build/ng-common-2026/demo-fork.json");if(!m.localForkOnly||m.chainId!==196||!Number.isSafeInteger(m.forkBlockNumber))throw new Error("Invalid local snapshot");process.stdout.write(String(m.forkBlockNumber))')
    (anvil --fork-url https://rpc.xlayer.tech --fork-block-number "$BLOCK" --chain-id 196 --port 8590 --host 127.0.0.1 --no-fork-node-info --load-state build/ng-common-2026/demo-state.json --silent >build/ng-common-2026/demo-anvil.log 2>&1 &)
    for i in $(seq 1 30); do cast block-number --rpc-url http://127.0.0.1:8590 >/dev/null 2>&1 && break; sleep 1; done
    cp build/ng-common-2026/demo-config.json web/dist/config.json
  else
    PORT=8590 bash scripts/web-fixture.sh
  fi
fi
node scripts/load-rule-demo.ts
node scripts/save-rule-demo.mjs
node web/build.mjs
node scripts/serve-rule-demo.mjs
