#!/usr/bin/env bash
# Rehearse publishing the site on an anvil FORK of X Layer (nothing touches mainnet): a throwaway processor and circuit to hold the
# site, open its container, write the files, pay for activation, then read the site back as a viewer would. Throwaway keys only.
#   usage: bash scripts/deweb-fork.sh      (needs a built site: npm run web:build, and the fork world: npm run web:fixture)
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8583; RPC=http://127.0.0.1:$PORT
F=0x1f09DAeFA827f02CBb40967cc91b259763760761; OPEN=0x536add8f30f03b69f6fbF29d425A816A0dC50106; BIND=0x68809fd2fb343aa57d0aeb7f33defe477c9666f9
BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
HOLDER=$(fresh deweb-holder)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true; sleep 1
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/dw-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $HOLDER $BEM_HOLDER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
BEM=$(v $F 'bem()(address)'); FEE=$(v $F 'deployFee()(uint256)')
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $HOLDER $((FEE + 100000000)) >/dev/null
snd $HOLDER $BEM "approve(address,uint256)" $F $FEE >/dev/null
COUNT_BEFORE=$(v $F 'cpuCount()(uint256)')
R=$(snd $HOLDER $F "createCPU(string,string,string,uint256,uint256)" "SITE-HOST-FORK-TEST" "SITE" "fork test" 1000000 0)
read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"
PNUM=$COUNT_BEFORE   # the new processor's number is the factory count before it was created
[ "$(v $F 'cpuAt(uint256)(address)' $PNUM | tr A-F a-f)" = "$(echo $CIRC | tr A-F a-f)" ] || { echo "processor number mismatch"; exit 1; }
snd $HOLDER $BEM "approve(address,uint256)" $TRAN 100000000 >/dev/null
snd $HOLDER $TRAN "mint(uint256,uint256)" 0 6 >/dev/null
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)"); TFEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)')
NL=$(node spike/toy.mjs | awk '/^netlist/{print $2}')
ID=$(snd $HOLDER $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $TFEE | node spike/rcpt.mjs tapedout $TOPIC)
echo "processor number $PNUM ($CIRC), circuit #$ID, holder $HOLDER"
CONTAINER=$(v $OPEN 'accountOf(address,uint256)(address)' $CIRC $ID)
echo "== 1. container before opening: opened=$(v $OPEN 'isOpened(address,uint256)(bool)' $CIRC $ID)  (check says what a viewer would say)"
node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC 2>&1 | grep -E "opened|activated" || true
echo "== 2. open the container (fee $(v $OPEN 'FEE()(uint256)') wei)"
snd $HOLDER $OPEN "open(address,uint256)" $CIRC $ID --value $(v $OPEN 'FEE()(uint256)') >/dev/null
echo "   opened=$(v $OPEN 'isOpened(address,uint256)(bool)' $CIRC $ID) container $CONTAINER"
echo "== 3. publish the built site"
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --unlocked --from $HOLDER
echo "== 4. before paying for activation"
node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC 2>&1 | grep -E "activated|OK|FAILED" || true
echo "== 5. activate with bind(name, container, 1 month); monthlyFee = $(v $BIND 'monthlyFee()(uint256)') wei"
NAME="$ID.2.$PNUM.tape"
snd $HOLDER $BIND "bind(string,address,uint256)" "$NAME" $CONTAINER 1 --value $(v $BIND 'monthlyFee()(uint256)') | head -c 300; echo
echo "== 6. after"
node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC
echo "gateway URL form: https://$ID-2-$PNUM.tapekit.org/"
echo "export PNUM=$PNUM ID=$ID CONTAINER=$CONTAINER"
