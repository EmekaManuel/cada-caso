#!/usr/bin/env bash
# A local TEST world for the web app: an anvil FORK of X Layer (nothing touches mainnet) with a throwaway processor, the
# library fixture taped out, signed by a throwaway lawyer, registered, priced and for sale. Leaves anvil running.
#   usage: bash scripts/web-fixture.sh      then: node web/build.mjs --config web/dist/config.json
# All keys are throwaway test keys derived from labels, used only on the fork.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=${PORT:-8582}; RPC=http://127.0.0.1:$PORT
F=0x1f09DAeFA827f02CBb40967cc91b259763760761; BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
ADMIN=$(fresh web-admin); TAPER=$(fresh web-taper); TREAS=$(fresh web-treasury)
LAWYER_PK=$(cast keccak "rule-certificates web lawyer"); LAWYER=$(cast wallet address --private-key $LAWYER_PK)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/web-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $ADMIN $TAPER $TREAS $BEM_HOLDER $LAWYER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; [ $a != $LAWYER ] && cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
BEM=$(v $F 'bem()(address)'); FEE=$(v $F 'deployFee()(uint256)')
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $TAPER $((FEE + 100000000)) >/dev/null
snd $TAPER $BEM "approve(address,uint256)" $F $FEE >/dev/null
R=$(snd $TAPER $F "createCPU(string,string,string,uint256,uint256)" "WEB-TEST-DELETE-ME" "WEB" "fork test" 1000000 0)
read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"
snd $TAPER $BEM "approve(address,uint256)" $TRAN 100000000 >/dev/null
snd $TAPER $TRAN "mint(uint256,uint256)" 0 400 >/dev/null
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)"); TFEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)')
B=build/library-late-fee
NL=$(node -e "process.stdout.write(require('./$B/compiled.json').netlist)"); NI=$(node -e "process.stdout.write(String(require('./$B/compiled.json').nIn))"); NO=$(node -e "process.stdout.write(String(require('./$B/compiled.json').nOut))")
CID=$(snd $TAPER $CIRC "tapeout(bytes,uint32,uint32)" $NL $NI $NO --value $TFEE | node spike/rcpt.mjs tapedout $TOPIC)
REG=$(forge create src/SignoffRegistry.sol:SignoffRegistry --root contracts --rpc-url $RPC --unlocked --from $TREAS --broadcast --json --constructor-args $ADMIN $F 2>/dev/null | python3 -c "import sys,json;print(json.load(sys.stdin)['deployedTo'])")
DESK=$(forge create src/CertificateDesk.sol:CertificateDesk --root contracts --rpc-url $RPC --unlocked --from $TREAS --broadcast --json --constructor-args $REG $TREAS 1000 1000000000000000 2>/dev/null | python3 -c "import sys,json;print(json.load(sys.stdin)['deployedTo'])")
snd $ADMIN $REG "approveSigner(address,uint8,string,string,string)" $LAWYER 0 "Test Lawyer (fork only)" "ZZ" "TEST-0001" >/dev/null
PUB_PK=$(cast keccak "rule-certificates web publisher"); PUB=$(cast wallet address --private-key $PUB_PK)
cast rpc anvil_setBalance $PUB 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null
snd $ADMIN $REG "approveSigner(address,uint8,string,string,string)" $PUB 1 "Test Publisher (fork only)" "" "" >/dev/null
EFF=$(date +%s)
node engine/signoff-cli.ts sign --compiled $B/compiled.json --doc $B/certified-document.json --circuit $CID --processor $CIRC --registry $REG --rpc $RPC --effective $EFF --as practitioner --test-only --yes -- --private-key $LAWYER_PK > /tmp/web-sign.out
SIG=$(grep -m1 '^signature' /tmp/web-sign.out | cut -d' ' -f2); TUPLE=$(grep -m1 '^registerRule tuple' /tmp/web-sign.out | cut -d' ' -f3-); CAP=$(grep -m1 '^registerRule gasCap' /tmp/web-sign.out | cut -d' ' -f3)
snd $TREAS $REG 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' "$TUPLE" $LAWYER $SIG $CAP >/dev/null
RULEID=$(v $REG 'ruleIdAt(uint256)(bytes32)' 0)
# a second rule, signed by a PUBLISHER (not a lawyer): the NDPC draft, fork only
B2=build/ndpc-registration-nigeria
NL2=$(node -e "process.stdout.write(require('./$B2/compiled.json').netlist)"); NI2=$(node -e "process.stdout.write(String(require('./$B2/compiled.json').nIn))"); NO2=$(node -e "process.stdout.write(String(require('./$B2/compiled.json').nOut))")
CID2=$(snd $TAPER $CIRC "tapeout(bytes,uint32,uint32)" $NL2 $NI2 $NO2 --value $TFEE | node spike/rcpt.mjs tapedout $TOPIC)
printf 'SIGN\n' | node engine/signoff-cli.ts sign --compiled $B2/compiled.json --doc $B2/certified-document.json --circuit $CID2 --processor $CIRC --registry $REG --rpc $RPC --effective $EFF --as publisher --publish-draft -- --private-key $PUB_PK > /tmp/web-sign2.out
SIG2=$(grep -m1 '^signature' /tmp/web-sign2.out | cut -d' ' -f2); TUPLE2=$(grep -m1 '^registerRule tuple' /tmp/web-sign2.out | cut -d' ' -f3-); CAP2=$(grep -m1 '^registerRule gasCap' /tmp/web-sign2.out | cut -d' ' -f3)
snd $TREAS $REG 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' "$TUPLE2" $PUB $SIG2 $CAP2 >/dev/null
RULEID2=$(v $REG 'ruleIdAt(uint256)(bytes32)' 1)
snd $TAPER $DESK "setPrice(bytes32,uint128)" $RULEID2 10000000000000000 >/dev/null   # 0.01 OKB
snd $TAPER $DESK "setPrice(bytes32,uint128)" $RULEID 20000000000000000 >/dev/null   # 0.02 OKB
HASH=$(node -e "const {ruleHash}=require('./$B/compiled.json');process.stdout.write(ruleHash)" 2>/dev/null || true)
mkdir -p web/dist/docs
node -e "
const fs=require('fs');const m=JSON.parse(fs.readFileSync('$B/compiled.json','utf8'));
const doc=fs.readFileSync('$B/certified-document.json','utf8').trim();
fs.writeFileSync('web/dist/docs/'+m.ruleHash.toLowerCase()+'.json',doc);
const m2=JSON.parse(fs.readFileSync('$B2/compiled.json','utf8'));fs.writeFileSync('web/dist/docs/'+m2.ruleHash.toLowerCase()+'.json',fs.readFileSync('$B2/certified-document.json','utf8').trim());
fs.writeFileSync(process.env.WEB_FIXTURE_CONFIG || 'web/dist/config.json',JSON.stringify({chainId:196,chainName:'X Layer (LOCAL FORK, test only)',rpcs:['$RPC'],registry:'$REG',desk:'$DESK',docsBase:'docs',working:'Test deployment on a local fork. Nothing here is real.',onChainUrl:'https://1-2-424.tapekit.org/'},null,2));
"
echo "fork up on $RPC; registry $REG; desk $DESK; rule $RULEID; circuit $CIRC #$CID; lawyer $LAWYER"
echo "test payer: $TREAS (impersonated, funded)"
echo "circuit owner (earns the rule fees): $TAPER"
echo "export OWNER=$TAPER PAYER=$TREAS"
