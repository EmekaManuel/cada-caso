#!/usr/bin/env bash
# Rehearsal of the stage 2 spike on an anvil fork of X Layer. Nothing here touches mainnet.
#   anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port 8571 &   then   ./fork-rehearsal.sh
set -u
D=$(cd "$(dirname "$0")" && pwd)
RPC=${FORK_RPC:-http://127.0.0.1:8571}
F=0x1f09DAeFA827f02CBb40967cc91b259763760761
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952
BEMHOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15  # protocol wallet, impersonated on the fork only
ME=0x00000000000000000000000000000000C0FFEE01     # fresh test address (anvil dev accounts carry EIP-7702 code on mainnet and cannot receive ERC-1155)
OTHER=0x00000000000000000000000000000000000A11CE
THIRD=0x000000000000000000000000000000000000B0B0
NL=$(node $D/toy.mjs | awk '/^netlist/{print $2}')
send(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}" 2>&1; }
try(){ printf '%-56s' "$1"; shift; out=$("$@" 2>&1); if [ $? -eq 0 ]; then echo "OK   $(echo $out | head -c 60)"; else echo "REVERT: $(echo "$out" | grep -o 'reverted: [^"]*\|custom error [^ ]*\|"message":"[^"]*' | head -1 | cut -c1-110)"; fi; }
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }

DEPLOY=$(v $F "deployFee()(uint256)"); echo "deployFee (BEM base units, 8 decimals)=$DEPLOY  factory.bem()=$(v $F 'bem()(address)')  MAX_MINT_PRICE=$(v $F 'MAX_MINT_PRICE()(uint256)')"
for a in $ME $OTHER $THIRD; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
cast rpc anvil_impersonateAccount $BEMHOLDER --rpc-url $RPC >/dev/null; cast rpc anvil_setBalance $BEMHOLDER 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null
send $BEMHOLDER $BEM "transfer(address,uint256)" $ME $((DEPLOY*3)) >/dev/null; send $BEMHOLDER $BEM "transfer(address,uint256)" $OTHER $((DEPLOY)) >/dev/null
echo "dev account BEM balance=$(v $BEM 'balanceOf(address)(uint256)' $ME)"
try "createCPU without BEM approval" cast send --unlocked --from $ME --rpc-url $RPC $F "createCPU(string,string,string,uint256,uint256)" "SPIKE-TEST-DELETE-ME" "SPIKE" "throwaway spike processor, not a product" 1000 100000
try "createCPU with value attached (nonpayable?)" cast send --unlocked --from $ME --rpc-url $RPC $F "createCPU(string,string,string,uint256,uint256)" "SPIKE" "SPIKE" "x" 1000 1000000000000 --value 1
try "createCPU, mint price over MAX_MINT_PRICE" cast send --unlocked --from $ME --rpc-url $RPC $F "createCPU(string,string,string,uint256,uint256)" "SPIKE" "SPIKE" "x" 1000 1000000000001
R=$(send $ME $BEM "approve(address,uint256)" $F $DEPLOY); echo "BEM approve gas=$(echo $R | node $D/rcpt.mjs gas)"
R=$(send $ME $F "createCPU(string,string,string,uint256,uint256)" "SPIKE-TEST-DELETE-ME" "SPIKE" "throwaway spike processor, not a product" 1000 100000)
echo "createCPU gas=$(echo $R | node $D/rcpt.mjs gas)  BEM left=$(v $BEM 'balanceOf(address)(uint256)' $ME)"
read CIRC TRAN <<< "$(echo $R | node $D/rcpt.mjs created $F)"
echo "circuits=$CIRC transistors=$TRAN"
[ -n "$CIRC" ] || { echo "createCPU failed, stopping"; exit 1; }
echo "--- fees on a brand-new processor"
PF=$(v $TRAN 'protocolFee()(uint256)'); PRICE=$(v $TRAN 'mintPrice()(uint256)'); FEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)')
echo "TAPEOUT_FEE=$FEE protocolFee(per mint call)=$PF mintPrice=$PRICE supplyCap=$(v $TRAN 'supplyCap()(uint256)') creator=$(v $TRAN 'creator()(address)') TREASURY=$(v $CIRC 'TREASURY()(address)') circuits.factory=$(v $CIRC 'factory()(address)')"
echo "--- mint rules (BEM-denominated on this processor)"
try "mint with OKB attached (should be refused)" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 0 5 --value 1000000
try "mint without BEM approval" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 0 5
send $ME $BEM "approve(address,uint256)" $TRAN 1000000000 >/dev/null; send $OTHER $BEM "approve(address,uint256)" $TRAN 1000000000 >/dev/null
try "stranger mints 5 NAND (5*price+fee)" cast send --unlocked --from $OTHER --rpc-url $RPC $TRAN "mint(uint256,uint256)" 0 5
echo "BEM: creator=$(v $BEM 'balanceOf(address)(uint256)' $ME) stranger=$(v $BEM 'balanceOf(address)(uint256)' $OTHER) transistorsContract=$(v $BEM 'balanceOf(address)(uint256)' $TRAN)"
echo "owed(creator)=$(v $TRAN 'owed(address)(uint256)' $ME) owed(protocolWallet)=$(v $TRAN 'owed(address)(uint256)' $BEMHOLDER) owed(stranger)=$(v $TRAN 'owed(address)(uint256)' $OTHER) contractBalance=$(cast balance $TRAN --rpc-url $RPC)"
try "mint id 2 (not NAND/LATCH)" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 2 1
try "creator mints 6 NAND for the toy" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 0 6
echo "minted=$(v $TRAN 'minted()(uint256)') of cap 1000"
try "mint 990 LATCH (shared cap: 11+990 > 1000)" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 1 990
try "mint 989 LATCH (fills the shared cap)" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "mint(uint256,uint256)" 1 989
try "withdraw by creator (pull proceeds)" cast send --unlocked --from $ME --rpc-url $RPC $TRAN "withdraw()"
echo "owed(creator) after=$(v $TRAN 'owed(address)(uint256)' $ME)  creator BEM now=$(v $BEM 'balanceOf(address)(uint256)' $ME)  contract BEM left=$(v $BEM 'balanceOf(address)(uint256)' $TRAN)"
echo "--- tape-out failure modes"
try "tapeout, fee too low" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $((FEE-1))
try "tapeout, fee too high" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $((FEE+1))
try "tapeout, caller holds no NAND" cast send --unlocked --from $THIRD --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $FEE
try "tapeout, bad opcode" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" 0x09000002000003 3 1 --value $FEE
try "tapeout, forward reference" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" 0x00000009000003 3 1 --value $FEE
try "tapeout, nOut=0" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 0 --value $FEE
try "tapeout, truncated record" cast send --unlocked --from $ME --rpc-url $RPC $CIRC "tapeout(bytes,uint32,uint32)" 0x0000000200 3 1 --value $FEE
echo "--- tape out the toy"
TRE=$(v $CIRC 'TREASURY()(address)'); T0=$(cast balance $TRE --rpc-url $RPC); B0=$(cast balance $ME --rpc-url $RPC)
R=$(send $ME $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1 --value $FEE)
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)")
ID=$(echo $R | node $D/rcpt.mjs tapedout $TOPIC)
echo "tapeout gas=$(echo $R | node $D/rcpt.mjs gas) id-from-receipt=$ID nextId()=$(v $CIRC 'nextId()(uint256)') treasury received=$(( $(cast balance $TRE --rpc-url $RPC) - T0 )) wei"
echo "circuitInfo=$(cast call $CIRC 'circuitInfo(uint256)(uint32,uint32,uint32,uint32)' $ID --rpc-url $RPC | tr '\n' ' ') ownerOf=$(v $CIRC 'ownerOf(uint256)(address)' $ID)"
echo "netlist stored == submitted: $([ "$(cast call $CIRC 'netlist(uint256)(bytes)' $ID --rpc-url $RPC)" = "$NL" ] && echo yes || echo NO)   NAND left=$(v $TRAN 'balanceOf(address,uint256)(uint256)' $ME 0)"
echo "--- eval (majority: expect 0 0 0 1 0 1 1 1)"
for i in 0 1 2 3 4 5 6 7; do printf "%s " "$(cast call $CIRC 'eval(uint256,bytes)(bytes)' $ID $(printf '0x%02x' $i) --rpc-url $RPC)"; done; echo
echo "eval gas estimate=$(cast estimate $CIRC 'eval(uint256,bytes)(bytes)' $ID 0x07 --rpc-url $RPC)"
try "eval, extra input bytes" cast call $CIRC "eval(uint256,bytes)(bytes)" $ID 0xff07 --rpc-url $RPC
try "eval, empty input" cast call $CIRC "eval(uint256,bytes)(bytes)" $ID 0x --rpc-url $RPC
try "eval, nonexistent id" cast call $CIRC "eval(uint256,bytes)(bytes)" 999 0x01 --rpc-url $RPC
try "step on a combinational circuit" cast call $CIRC "step(uint256,bytes,bytes)(bytes,bytes)" $ID 0x 0x07 --rpc-url $RPC
echo "CIRC=$CIRC ID=$ID"
