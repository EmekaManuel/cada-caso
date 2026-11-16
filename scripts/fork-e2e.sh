#!/usr/bin/env bash
# End-to-end rehearsal of the sign-off flow on an anvil FORK of X Layer. Nothing touches mainnet. All keys here are throwaway
# test keys derived from labels, used only on the fork.
#   usage: bash scripts/fork-e2e.sh        (needs: anvil, forge, cast, node 24; npm run compile for the fixture)
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8581; RPC=http://127.0.0.1:$PORT
F=0x1f09DAeFA827f02CBb40967cc91b259763760761; BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
ADMIN=$(fresh e2e-admin); TAPER=$(fresh e2e-taper); ANYONE=$(fresh e2e-anyone)
LAWYER_PK=$(cast keccak "rule-certificates e2e lawyer"); LAWYER=$(cast wallet address --private-key $LAWYER_PK)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
pass=0; failn=0
expect_ok(){ if eval "$2" >/tmp/e2e.out 2>&1; then echo "  PASS  $1"; pass=$((pass+1)); else echo "  FAIL  $1"; sed 's/^/        /' /tmp/e2e.out | tail -8; failn=$((failn+1)); fi; }
expect_refused(){ if eval "$2" >/tmp/e2e.out 2>&1; then echo "  FAIL  $1  (it should have been refused)"; failn=$((failn+1)); elif [ -n "${3:-}" ] && ! grep -q -- "$3" /tmp/e2e.out; then echo "  FAIL  $1 (refused, but not for the expected reason: $3)"; tail -3 /tmp/e2e.out; failn=$((failn+1)); else grep -q "REFUSED" /tmp/e2e.out && echo "  PASS  $1  -> $(grep -m1 REFUSED /tmp/e2e.out | cut -c1-150)" && pass=$((pass+1)) || { echo "  FAIL  $1 (failed, but not a clean refusal)"; tail -4 /tmp/e2e.out; failn=$((failn+1)); }; fi; }

(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/e2e-anvil.log 2>&1 &) ; for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
trap 'pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port '$PORT'"' EXIT
for a in $ADMIN $TAPER $ANYONE $BEM_HOLDER $LAWYER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; [ $a != $LAWYER ] && cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done

echo "== setup on the fork: processor, transistors, two circuits, registry"
BEM=$(v $F 'bem()(address)'); FEE=$(v $F 'deployFee()(uint256)')
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $TAPER $((FEE + 100000000)) >/dev/null
snd $TAPER $BEM "approve(address,uint256)" $F $FEE >/dev/null
R=$(snd $TAPER $F "createCPU(string,string,string,uint256,uint256)" "E2E-TEST-DELETE-ME" "E2E" "fork test" 1000000 0)
read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"
snd $TAPER $BEM "approve(address,uint256)" $TRAN 100000000 >/dev/null
snd $TAPER $TRAN "mint(uint256,uint256)" 0 400 >/dev/null
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)"); TFEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)')
tape(){ NL=$(node -e "const m=require('./build/$1/compiled.json');process.stdout.write(m.netlist)"); NI=$(node -e "process.stdout.write(String(require('./build/$1/compiled.json').nIn))"); NO=$(node -e "process.stdout.write(String(require('./build/$1/compiled.json').nOut))"); snd $TAPER $CIRC "tapeout(bytes,uint32,uint32)" $NL $NI $NO --value $TFEE | node spike/rcpt.mjs tapedout $TOPIC; }
FIX_ID=$(tape library-late-fee); OTHER_ID=$(tape notice-to-quit-lagos)
REG=$(forge create src/SignoffRegistry.sol:SignoffRegistry --root contracts --rpc-url $RPC --unlocked --from $ANYONE --broadcast --json --constructor-args $ADMIN $F 2>/dev/null | python3 -c "import sys,json;print(json.load(sys.stdin)['deployedTo'])")
snd $ADMIN $REG "approveSigner(address,uint8,string,string,string)" $LAWYER 0 "E2E Test Lawyer" "ZZ" "E2E-1" >/dev/null
echo "   processor $CIRC; fixture circuit #$FIX_ID; a different circuit (#$OTHER_ID); registry $REG; approved signer $LAWYER"

C=build/library-late-fee; EFF=$(date +%s)
BASE="--processor $CIRC --registry $REG --rpc $RPC"
echo "== the lawyer's tool"
expect_ok      "prepare passes for the right circuit (read back from the chain), measures gas, matches the contract's digest" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as practitioner --out /tmp/e2e-typed.json --test-only"
TUPLE=$(grep -m1 '^registerRule tuple' /tmp/e2e.out | cut -d' ' -f3-)
expect_refused "refuses a circuit that does not compute the certified rule (a different circuit, id #$OTHER_ID)" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as practitioner --out /tmp/x.json --test-only" "does not compute the certified rule"
expect_refused "refuses a rule that is still a draft with open points (no --test-only)" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as practitioner --out /tmp/x.json" "not ready to sign"
expect_refused "refuses --test-only against the real X Layer chain (read-only calls only)" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --processor 0x839bdD6fa7A66416A609A735e11DE5411B98574e --circuit 1 --registry $REG --rpc https://rpc.xlayer.tech --effective $EFF --as practitioner --out /tmp/x.json --test-only" "only allowed against a local fork"
expect_refused "no signature is produced when the check fails (sign on the wrong circuit)" \
  "node engine/signoff-cli.ts sign --compiled $C/compiled.json --doc $C/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as practitioner --test-only --yes -- --private-key $LAWYER_PK" "does not compute the certified rule"
expect_refused "sign stops, and signs nothing, unless the lawyer types SIGN (no answer given)" \
  "node engine/signoff-cli.ts sign --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as practitioner --test-only -- --private-key $LAWYER_PK < /dev/null" "nothing was signed"
expect_ok      "the plain-language summary comes first, then asks; typing SIGN signs" \
  "echo SIGN | node engine/signoff-cli.ts sign --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as practitioner --test-only -- --private-key $LAWYER_PK && grep -q 'YOU ARE ABOUT TO SIGN OFF THIS RULE' /tmp/e2e.out && grep -q 'Cases covered' /tmp/e2e.out && [ \$(grep -n 'YOU ARE ABOUT' /tmp/e2e.out | cut -d: -f1) -lt \$(grep -n 'technical details' /tmp/e2e.out | cut -d: -f1) ]"
expect_refused "sign refuses to run without saying whether the signer is a practitioner or a publisher" \
  "node engine/signoff-cli.ts sign --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID --processor $CIRC --registry $REG --rpc $RPC --effective $EFF --test-only --yes -- --private-key $LAWYER_PK" "say who is signing"
expect_ok      "a publisher signing is told they are publishing, not certifying" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID --processor $CIRC --registry $REG --rpc $RPC --effective $EFF --as publisher --out /tmp/e2e-pub.json --test-only && grep -q 'PUBLISH THIS RULE' /tmp/e2e.out && grep -q 'Not certified by a lawyer' /tmp/e2e.out && ! grep -q 'correctly applies the law' /tmp/e2e.out"
expect_ok      "sign produces a signature when every check passes" \
  "node engine/signoff-cli.ts sign --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as practitioner --test-only --yes -- --private-key $LAWYER_PK"
SIG=$(grep -m1 '^signature' /tmp/e2e.out | cut -d' ' -f2); TUPLE=$(grep -m1 '^registerRule tuple' /tmp/e2e.out | cut -d' ' -f3-); CAP=$(grep -m1 '^registerRule gasCap' /tmp/e2e.out | cut -d' ' -f3)
echo "== registering the signed rule on the fork, then the PUBLIC check"
expect_ok      "registerRule accepts the tool's signature (submitted by an unrelated address)" \
  "snd $ANYONE $REG 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' '$TUPLE' $LAWYER $SIG $CAP"
expect_ok      "public verify: chain netlist + registry's signed hash reproduce the certified document" \
  "node engine/signoff-cli.ts verify --doc $C/certified-document.json --circuit $FIX_ID $BASE"
expect_refused "public verify of an unregistered circuit says so" \
  "node engine/signoff-cli.ts verify --doc $C/certified-document.json --circuit $OTHER_ID $BASE" "no sign-off for this circuit"
echo "== explicit publisher draft path, with the exact label (still only on the fork)"
D=build/notice-to-quit-lagos
PUB_PK=$(cast keccak "rule-certificates e2e publisher"); PUB=$(cast wallet address --private-key $PUB_PK)
snd $ADMIN $REG "approveSigner(address,uint8,string,string,string)" $PUB 1 "E2E Draft Publisher" "" "" >/dev/null
expect_refused "draft publishing refuses practitioner mode" \
  "node engine/signoff-cli.ts prepare --compiled $D/compiled.json --doc $D/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as practitioner --publish-draft --out /tmp/e2e-draft.json" "requires --as publisher"
expect_refused "fixture cannot use the publisher draft exception" \
  "node engine/signoff-cli.ts prepare --compiled $C/compiled.json --doc $C/certified-document.json --circuit $FIX_ID $BASE --effective $EFF --as publisher --publish-draft --out /tmp/e2e-draft.json" "requires a draft"
expect_refused "draft publishing cannot skip confirmation with --yes" \
  "node engine/signoff-cli.ts sign --compiled $D/compiled.json --doc $D/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as publisher --publish-draft --yes -- --private-key $PUB_PK" "--yes is only allowed"
expect_refused "actual signing wallet must be approved as a publisher" \
  "node engine/signoff-cli.ts sign --compiled $D/compiled.json --doc $D/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as publisher --publish-draft -- --private-key $LAWYER_PK < /dev/null" "requested signer kind"
expect_ok "publisher types SIGN and signs the labelled draft without --test-only" \
  "echo SIGN | node engine/signoff-cli.ts sign --compiled $D/compiled.json --doc $D/certified-document.json --circuit $OTHER_ID $BASE --effective $EFF --as publisher --publish-draft -- --private-key $PUB_PK && grep -q 'Draft rule, not reviewed by a lawyer. Do not rely on it.' /tmp/e2e.out"
SIG=$(grep -m1 '^signature' /tmp/e2e.out | cut -d' ' -f2); TUPLE=$(grep -m1 '^registerRule tuple' /tmp/e2e.out | cut -d' ' -f3-); CAP=$(grep -m1 '^registerRule gasCap' /tmp/e2e.out | cut -d' ' -f3)
expect_ok "registerRule accepts the publisher draft signature and label" \
  "snd $ANYONE $REG 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)' '$TUPLE' $PUB $SIG $CAP"
expect_ok "public verify checks the draft flag and exact label against the registry" \
  "node engine/signoff-cli.ts verify --doc $D/certified-document.json --circuit $OTHER_ID $BASE && grep -q 'draft flag and exact label match the registry' /tmp/e2e.out"
echo; echo "e2e: $pass passed, $failn failed"; [ $failn -eq 0 ]
