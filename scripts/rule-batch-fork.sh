#!/usr/bin/env bash
# Publish the complete draft batch ONLY on a throwaway X Layer fork, then recheck and issue one test record per rule.
# This never reads .env, uses a real keystore, or sends to mainnet.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=${PORT:-8590}; export PORT
case "$PORT" in ''|*[!0-9]*) echo "Invalid local fork port"; exit 1;; esac
node scripts/build-rule-batch.ts
. scripts/processor-params.env
INIT=$(mktemp "${TMPDIR:-/tmp}/cada-caso-batch-init.XXXXXX")
trap 'rm -f "$INIT"' EXIT
# Reuse the existing trusted fork fixture, but exercise the planned mint price and supply with ample TEST BEM.
node --input-type=module - "$INIT" "$PRICE" "$SUPPLY" <<'JS'
import fs from 'node:fs';
let text = fs.readFileSync('scripts/web-fixture.sh', 'utf8');
for (const [before, after] of [
  ['"fork test" 1000000 0)', `"fork test" ${process.argv[4]} ${process.argv[3]})`],
  ['$((FEE + 100000000))', '$((FEE + 1000000000))'],
  ['"approve(address,uint256)" $TRAN 100000000', '"approve(address,uint256)" $TRAN 10000000000'],
]) { if (!text.includes(before)) throw new Error('Fork fixture changed; review adaptation before running'); text = text.replace(before, after); }
fs.writeFileSync(process.argv[2], text);
JS
. "$INIT"
CLIENT=$(cast client --rpc-url "$RPC")
case "$CLIENT" in *anvil*|*Anvil*|*hardhat*|*Hardhat*) ;; *) echo "REFUSED: not a local test client"; exit 1;; esac
[ "$RPC" = "http://127.0.0.1:$PORT" ] || { echo "REFUSED: non-local RPC"; exit 1; }
[ "$(cast chain-id --rpc-url "$RPC")" = 196 ] || { echo "REFUSED: wrong chain"; exit 1; }
MIN_PRICE=$(v "$DESK" 'minPrice()(uint256)')
PF=$(v "$TRAN" 'protocolFee()(uint256)')
MINT_PRICE=$(v "$TRAN" 'mintPrice()(uint256)')
[ "$MINT_PRICE" = "$PRICE" ] || { echo "REFUSED: unexpected mint price"; exit 1; }
snd "$TAPER" "$TRAN" 'withdraw()' >/dev/null
START=$(v "$BEM" 'balanceOf(address)(uint256)' "$TAPER"); LOW=$START
COUNT=0
: > build/ng-common-2026/fork-rules.jsonl
node --input-type=module -e 'import fs from "node:fs";const b=JSON.parse(fs.readFileSync("build/ng-common-2026/batch.json"));if(b.count!==20)throw new Error("Expected20drafts");fs.writeFileSync("build/ng-common-2026/fork-order.txt",b.rules.map(r=>r.id).join("\n")+"\n")'
while IFS= read -r ID; do
  DIR="build/ng-common-2026/$ID"
  read G NI NO NL <<< "$(node -e 'const m=require("./"+process.argv[1]+"/compiled.json");process.stdout.write([m.stats.gates,m.nIn,m.nOut,m.netlist].join(" "))' "$DIR")"
  snd "$TAPER" "$TRAN" 'mint(uint256,uint256)' 0 "$G" >/dev/null
  BAL=$(v "$BEM" 'balanceOf(address)(uint256)' "$TAPER"); [ "$BAL" -lt "$LOW" ] && LOW=$BAL
  CID=$(snd "$TAPER" "$CIRC" 'tapeout(bytes,uint32,uint32)' "$NL" "$NI" "$NO" --value "$TFEE" | node spike/rcpt.mjs tapedout "$TOPIC")
  snd "$TAPER" "$TRAN" 'withdraw()' >/dev/null
  SIGN_OUT="build/ng-common-2026/$ID/fork-signoff.txt"
  printf 'SIGN\n' | node engine/signoff-cli.ts sign --compiled "$DIR/compiled.json" --doc "$DIR/certified-document.json" --circuit "$CID" --processor "$CIRC" --registry "$REG" --rpc "$RPC" --effective "$EFF" --as publisher --publish-draft -- --private-key "$PUB_PK" > "$SIGN_OUT"
  SIG=$(awk '/^signature /{print $2;exit}' "$SIGN_OUT")
  TUPLE=$(sed -n 's/^registerRule tuple //p' "$SIGN_OUT")
  CAP=$(awk '/^registerRule gasCap /{print $3;exit}' "$SIGN_OUT")
  snd "$TREAS" "$REG" 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' "$TUPLE" "$PUB" "$SIG" "$CAP" >/dev/null
  RID=$(v "$REG" 'ruleIdAt(uint256)(bytes32)' "$((COUNT + 2))")
  snd "$TAPER" "$DESK" 'setPrice(bytes32,uint128)' "$RID" "$MIN_PRICE" >/dev/null
  node --input-type=module - "$ID" "$RID" <<'JS'
import fs from 'node:fs';
const id=process.argv[2], rid=process.argv[3], dir='build/ng-common-2026/'+id;
const m=JSON.parse(fs.readFileSync(dir+'/compiled.json'));
fs.copyFileSync(dir+'/certified-document.json', 'web/dist/docs/'+m.ruleHash.toLowerCase()+'.json');
fs.appendFileSync('build/ng-common-2026/fork-rules.jsonl',JSON.stringify({id,ruleId:rid,hash:m.ruleHash})+'\n');
JS
  COUNT=$((COUNT + 1)); echo "PUBLISHED ON LOCAL FORK ONLY: $ID, circuit #$CID, $G NAND, price $(python3 -c "print($MIN_PRICE/1e18)") OKB"
done < build/ng-common-2026/fork-order.txt
END=$(v "$BEM" 'balanceOf(address)(uint256)' "$TAPER")
node --input-type=module - "$START" "$LOW" "$END" "$PF" "$PRICE" "$TFEE" <<'JS'
import fs from 'node:fs';
const [start,low,end,pf,price,tfee]=process.argv.slice(2).map(BigInt);
const summary={localForkOnly:true,publishedToMainnet:false,count:20,mintPriceBem:(Number(price)/1e8).toFixed(8),protocolFeePerMintBem:(Number(pf)/1e8).toFixed(8),minimumBemHeldForBatch:(Number(start-low)/1e8).toFixed(8),netBemSpent:(Number(start-end)/1e8).toFixed(8),tapeoutFeesOkb:(Number(20n*tfee)/1e18).toFixed(8)};
fs.writeFileSync('build/ng-common-2026/fork-costs.json',JSON.stringify(summary,null,2)+'\n');console.log(summary);
JS
node scripts/check-rule-batch-fork.ts
node web/build.mjs
node web/test-rule-batch-ui.mjs
echo "20 drafts published and rechecked on a LOCAL FORK ONLY. No mainnet transaction was sent."
