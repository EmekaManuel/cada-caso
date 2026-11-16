#!/usr/bin/env bash
# Rehearse publishing the site on an anvil FORK of X Layer (nothing touches mainnet): a throwaway processor and circuit to hold the
# site, open its container, write the files, pay for activation, then read the site back as a viewer would. Throwaway keys only.
#   usage: bash scripts/deweb-fork.sh            plan A: the admin account opens, appoints the deployer operator, and binds (needs the admin to sign 3 transactions)
#          MODE=b bash scripts/deweb-fork.sh     plan B: the deployer opens, publishes and binds while it holds the host circuit, then TRANSFERS it to the admin
#                                                (the admin signs nothing until the site needs an update, then appoints a time-limited operator)
#   needs a built site: npm run web:build
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8583; RPC=http://127.0.0.1:$PORT
F=0x1f09DAeFA827f02CBb40967cc91b259763760761; OPEN=0x536add8f30f03b69f6fbF29d425A816A0dC50106; REGS=0xd6EFb7adCc9c83dC4924ad56f6a8e4e969b9ADB6; BIND=0x68809fd2fb343aa57d0aeb7f33defe477c9666f9
BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
HOLDER=$(fresh deweb-deployer); SITEADMIN=$(fresh deweb-admin); STRANGER=$(fresh deweb-stranger)   # HOLDER = the deployer; SITEADMIN = who must hold the host circuit
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true; sleep 1
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/dw-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $HOLDER $SITEADMIN $STRANGER $BEM_HOLDER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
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
echo "processor number $PNUM ($CIRC), circuit #$ID, deployer $HOLDER, intended holder $SITEADMIN"
CONTAINER=$(v $OPEN 'accountOf(address,uint256)(address)' $CIRC $ID)
pass=0; failn=0
must_fail(){ if cast send --unlocked --from "$1" --rpc-url $RPC "${@:2}" >/tmp/dw.out 2>&1; then echo "  FAIL  $DESC (it succeeded, it should not have)"; failn=$((failn+1)); else echo "  PASS  $DESC  -> $(grep -m1 -o 'execution reverted[^"]*\|revert[^"]*' /tmp/dw.out | head -1 | cut -c1-80)"; pass=$((pass+1)); fi; }
must_work(){ if cast send --unlocked --from "$1" --rpc-url $RPC "${@:2}" >/tmp/dw.out 2>&1; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC"; tail -3 /tmp/dw.out; failn=$((failn+1)); fi; }
if [ "${MODE:-a}" = b ]; then
echo "== PLAN B 1. the deployer (holder for now) opens the container, publishes, and binds"
snd $HOLDER $OPEN "open(address,uint256)" $CIRC $ID --value $(v $OPEN 'FEE()(uint256)') >/dev/null
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --unlocked --from $HOLDER | tail -1
FEEM=$(v $BIND 'monthlyFee()(uint256)'); echo "   monthlyFee() read just now: $FEEM wei"
DESC="bind while the deployer holds the circuit"; must_work $HOLDER $BIND "bind(string,address,uint256)" "$ID.2.$PNUM.tape" $CONTAINER 1 --value $FEEM
DESC="the viewer-equivalent check passes before the hand-over"; if node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist >/tmp/dwchk.out 2>&1; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC"; tail -5 /tmp/dwchk.out; failn=$((failn+1)); fi
echo "== PLAN B 2. transfer the host circuit to the admin account"
snd $HOLDER $CIRC "transferFrom(address,address,uint256)" $HOLDER $SITEADMIN $ID >/dev/null; echo "   holder now $(v $CIRC 'ownerOf(uint256)(address)' $ID)"
DESC="the site is STILL shown as ok after the hand-over (activation follows the container)"; if node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist >/tmp/dwchk.out 2>&1; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC"; tail -5 /tmp/dwchk.out; failn=$((failn+1)); fi
DESC="the deployer can no longer change a byte of the site"; must_fail $HOLDER $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER evil.html text/html 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
DESC="the deployer cannot appoint itself operator"; must_fail $HOLDER $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 3600
echo "== PLAN B 3. later, to update: the admin appoints the deployer for one hour, the deployer publishes, the check runs, the window closes by itself"
DESC="admin appoints the deployer for 3600 s"; must_work $SITEADMIN $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 3600
echo "<!-- v2 -->" >> web/dist/index.html
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --unlocked --from $HOLDER | tail -1
DESC="the update is on chain and equals the new build"; if node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist >/tmp/dwchk.out 2>&1; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC"; tail -5 /tmp/dwchk.out; failn=$((failn+1)); fi
cast rpc evm_increaseTime 3700 --rpc-url $RPC >/dev/null; cast rpc evm_mine --rpc-url $RPC >/dev/null
DESC="after the hour the deployer can no longer write"; must_fail $HOLDER $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER evil.html text/html 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
sed -i.bak '$ d' web/dist/index.html; rm -f web/dist/index.html.bak
echo; echo "deweb rehearsal (plan B): $pass passed, $failn failed"; echo "gateway URL form: https://$ID-2-$PNUM.tapekit.org/"; [ $failn -eq 0 ]; exit $?
fi
echo "== 1. hand the host circuit to the admin account; the deployer is then a stranger to it"
snd $HOLDER $CIRC "transferFrom(address,address,uint256)" $HOLDER $SITEADMIN $ID >/dev/null
echo "   holder now $(v $CIRC 'ownerOf(uint256)(address)' $ID)"
echo "== 2. open the container (fee $(v $OPEN 'FEE()(uint256)') wei)"
snd $SITEADMIN $OPEN "open(address,uint256)" $CIRC $ID --value $(v $OPEN 'FEE()(uint256)') >/dev/null
echo "   opened=$(v $OPEN 'isOpened(address,uint256)(bool)' $CIRC $ID) container $CONTAINER"
DESC="the deployer, no longer the holder, cannot write to the (opened) site"; must_fail $HOLDER $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER x.txt text/plain 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
echo "== 3. the admin authorises the deployer as an operator for 3600 seconds (third argument of setOperator = ttl in seconds)"
DESC="a stranger cannot set an operator"; must_fail $STRANGER $REGS "setOperator(address,address,uint256)" $CONTAINER $STRANGER 3600
DESC="the deployer cannot appoint itself"; must_fail $HOLDER $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 3600
DESC="the admin (holder) sets the deployer as operator for 3600 s"; must_work $SITEADMIN $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 3600
SETAT=$(cast block latest --rpc-url $RPC -f timestamp)
UNTIL=$(cast logs --from-block latest --to-block latest --address $REGS "OperatorSet(address,address,address,uint40)" --rpc-url $RPC --json | node -e "const l=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(BigInt('0x'+l[0].data.slice(2).slice(-64)).toString())")
echo "   OperatorSet event: until = $UNTIL, block time $SETAT, difference $((UNTIL - SETAT)) s"
DESC="the event's until is block time + 3600 (the third argument is seconds from now)"; [ $((UNTIL - SETAT)) -ge 3599 ] && [ $((UNTIL - SETAT)) -le 3601 ] && { echo "  PASS  $DESC"; pass=$((pass+1)); } || { echo "  FAIL  $DESC"; failn=$((failn+1)); }
echo "== 4. publish as the OPERATOR (the deployer signs; the circuit stays with the admin)"
node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --unlocked --from $HOLDER | tail -2
echo "== 5. what the operator can NOT do"
DESC="the operator cannot appoint another operator"; must_fail $HOLDER $REGS "setOperator(address,address,uint256)" $CONTAINER $STRANGER 3600
DESC="the operator cannot activate the site (bind is for the holder only)"; must_fail $HOLDER $BIND "bind(string,address,uint256)" "$ID.2.$PNUM.tape" $CONTAINER 1
DESC="the operator cannot take the circuit"; must_fail $HOLDER $CIRC "transferFrom(address,address,uint256)" $SITEADMIN $HOLDER $ID
echo "== 6. activate: the HOLDER (admin) re-reads the fee, shows it, and binds"
FEEM=$(v $BIND 'monthlyFee()(uint256)'); echo "   monthlyFee() read just now: $FEEM wei  (value sent = 1 x $FEEM)"
DESC="the holder binds the name for 1 month at the fee just read"; must_work $SITEADMIN $BIND "bind(string,address,uint256)" "$ID.2.$PNUM.tape" $CONTAINER 1 --value $FEEM
echo "== 7. the viewer-equivalent check"
DESC="the chain holds exactly the local build, nothing added (checked with --dir)"; if node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist >/tmp/dwchk.out 2>&1; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC"; tail -5 /tmp/dwchk.out; failn=$((failn+1)); fi
tail -3 /tmp/dwchk.out
echo "== 8. time passes: after 3600 s the operator's access ends by itself"
cast rpc evm_increaseTime 3700 --rpc-url $RPC >/dev/null; cast rpc evm_mine --rpc-url $RPC >/dev/null
DESC="after the ttl the deployer can no longer change the site"; must_fail $HOLDER $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER evil.html text/html 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
DESC="the holder can still write (and does not need an operator)"; must_work $SITEADMIN $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER note.txt text/plain 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
DESC="--dir catches a file that is on chain but not in the build (the note.txt just written)"; if node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist >/tmp/dwchk.out 2>&1; then echo "  FAIL  $DESC (check passed)"; failn=$((failn+1)); elif grep -q "NOT in the local build: note.txt" /tmp/dwchk.out; then echo "  PASS  $DESC"; pass=$((pass+1)); else echo "  FAIL  $DESC (failed for another reason)"; tail -4 /tmp/dwchk.out; failn=$((failn+1)); fi
echo "== 9. revoking early: appoint, then set ttl 0"
DESC="holder re-appoints the deployer for 3600 s"; must_work $SITEADMIN $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 3600
DESC="holder revokes with ttl 0"; must_work $SITEADMIN $REGS "setOperator(address,address,uint256)" $CONTAINER $HOLDER 0
DESC="the revoked operator cannot write"; must_fail $HOLDER $REGS "putFile(address,string,string,bytes32,bytes)" $CONTAINER evil2.html text/html 0x0000000000000000000000000000000000000000000000000000000000000000 0x41
echo; echo "deweb rehearsal: $pass passed, $failn failed"
echo "gateway URL form: https://$ID-2-$PNUM.tapekit.org/"
echo "export PNUM=$PNUM ID=$ID CONTAINER=$CONTAINER"
[ $failn -eq 0 ]
