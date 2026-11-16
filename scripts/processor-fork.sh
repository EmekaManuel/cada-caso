#!/usr/bin/env bash
# Simulate creating the real processor and its first mint on an anvil FORK of X Layer, with the proposed parameters. Nothing touches mainnet.
# Prints the exact BEM and OKB that leave the creating wallet, what comes back, and re-checks the three facts about minting.
#   usage: bash scripts/processor-fork.sh   [NAME SYMBOL SUPPLY PRICE_BASE_UNITS FIRST_MINT]
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
NAME=${1:-Every Case}; SYMBOL=${2:-CASE}; SUPPLY=${3:-1000000}; PRICE=${4:-2000000}; FIRST=${5:-300}
STORY="Small legal rules for specific questions. Each rule is public, can be checked case by case by anyone, and is either certified by a named lawyer or clearly labelled as published by someone who is not a lawyer."
PORT=8584; RPC=http://127.0.0.1:$PORT; F=0x1f09DAeFA827f02CBb40967cc91b259763760761; BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
POOL=0x2CcF8aa17F5DF9Fb5D51C9de12135a913fF29f7A
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
DEPLOYER=$(fresh proc-deployer); STRANGER=$(fresh proc-stranger)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
bem(){ python3 -c "print('%.8f' % ($1/1e8))"; }
okb(){ python3 -c "print('%.6f' % ($1/1e18))"; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true; sleep 1
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/proc-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $DEPLOYER $STRANGER $BEM_HOLDER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
BEM=$(v $F 'bem()(address)'); DFEE=$(v $F 'deployFee()(uint256)')
echo "live: deployFee $(bem $DFEE) BEM, bem() $BEM"
# the deployer starts with exactly what the creation and the first mint need, plus a little for the second step
NEED_MINT=$((FIRST * PRICE))
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $DEPLOYER $((DFEE + NEED_MINT + 10000000)) >/dev/null
BEM0=$(v $BEM 'balanceOf(address)(uint256)' $DEPLOYER); OKB0=$(cast balance $DEPLOYER --rpc-url $RPC)
echo "== create: name \"$NAME\", symbol $SYMBOL, supply cap $SUPPLY, mint price $(bem $PRICE) BEM"
COUNT=$(v $F 'cpuCount()(uint256)')
snd $DEPLOYER $BEM "approve(address,uint256)" $F $DFEE >/dev/null
R=$(snd $DEPLOYER $F "createCPU(string,string,string,uint256,uint256)" "$NAME" "$SYMBOL" "$STORY" $SUPPLY $PRICE)
read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"
echo "   processor number $COUNT, circuits $CIRC, transistors $TRAN, createCPU gas $(echo $R | python3 -c 'import sys,json;print(int(json.load(sys.stdin)["gasUsed"],16))')"
echo "   on chain: name=$(v $CIRC 'name()(string)' | head -c 40) supplyCap=$(v $TRAN 'supplyCap()(uint256)') mintPrice=$(v $TRAN 'mintPrice()(uint256)') protocolFee=$(v $TRAN 'protocolFee()(uint256)') creator=$(v $TRAN 'creator()(address)')"
BEM1=$(v $BEM 'balanceOf(address)(uint256)' $DEPLOYER)
echo "   BEM spent on creation: $(bem $((BEM0 - BEM1)))"
echo "== first mint: $FIRST NAND"
PF=$(v $TRAN 'protocolFee()(uint256)'); COST=$((FIRST * PRICE + PF))
snd $DEPLOYER $BEM "approve(address,uint256)" $TRAN $COST >/dev/null
snd $DEPLOYER $TRAN "mint(uint256,uint256)" 0 $FIRST >/dev/null
BEM2=$(v $BEM 'balanceOf(address)(uint256)' $DEPLOYER)
echo "   BEM leaving the wallet for the mint: $(bem $((BEM1 - BEM2)))  (= $FIRST x $(bem $PRICE) + protocol fee $(bem $PF))"
echo "   owed to the creator (us): $(bem $(v $TRAN 'owed(address)(uint256)' $DEPLOYER)),  owed to the protocol: $(bem $(v $TRAN 'owed(address)(uint256)' $(v $TRAN 'protocolWallet()(address)')))"
snd $DEPLOYER $TRAN "withdraw()" >/dev/null
BEM3=$(v $BEM 'balanceOf(address)(uint256)' $DEPLOYER)
echo "== after withdrawing our own proceeds: BEM back $(bem $((BEM3 - BEM2)))"
echo "   NET BEM cost of creation + first mint: $(bem $((BEM0 - BEM3)))   (creation $(bem $DFEE) + one protocol fee $(bem $PF))"
OKB1=$(cast balance $DEPLOYER --rpc-url $RPC); echo "   OKB gas so far on the fork: $(okb $((OKB0 - OKB1)))"
echo "== the three facts, re-checked with these parameters"
cast rpc anvil_setBalance $STRANGER 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $STRANGER $((10 * PRICE + 10000000)) >/dev/null
snd $STRANGER $BEM "approve(address,uint256)" $TRAN $((10 * PRICE + PF)) >/dev/null
if snd $STRANGER $TRAN "mint(uint256,uint256)" 0 10 >/dev/null 2>&1; then echo "   1. who can mint: ANYONE. A stranger minted 10 NAND and paid $(bem $((10 * PRICE + PF))) BEM; owed(creator) now $(bem $(v $TRAN 'owed(address)(uint256)' $DEPLOYER))  -> the creator receives the proceeds, the protocol its fee per call"; else echo "   1. a stranger could NOT mint"; fi
TBEACON=$(cast call $F 'transistorBeacon()(address)' --rpc-url $RPC); TIMPL=$(cast call $TBEACON 'implementation()(address)' --rpc-url $RPC); TCODE=$(cast code $TIMPL --rpc-url $RPC)
FOUND=""; for sig in 'pause()' 'unpause()' 'setPaused(bool)' 'setMinter(address)' 'setAllowlist(address,bool)' 'addMinter(address)' 'grantRole(bytes32,address)' 'transferOwnership(address)' 'owner()' 'setMintPrice(uint256)' 'setSupplyCap(uint256)' 'setCreator(address)' 'upgradeTo(address)' 'upgradeToAndCall(address,bytes)'; do sel=$(cast sig "$sig"); echo "$TCODE" | grep -q "${sel#0x}" && FOUND="$FOUND $sig"; done
if [ -z "$FOUND" ]; then echo "   2. can minting be restricted, or the price or cap changed after creation: NO. None of 14 restriction, ownership, price, cap or upgrade functions exists in the live transistor code ($TIMPL, beacon owner $(cast call $TBEACON 'owner()(address)' --rpc-url $RPC))"; else echo "   2. FOUND restriction-type functions:$FOUND"; fi
LEFT=$((SUPPLY - $(v $TRAN 'minted()(uint256)')))
snd $DEPLOYER $BEM "approve(address,uint256)" $TRAN 0 >/dev/null || true
echo "   3. one shared cap: minted()=$(v $TRAN 'minted()(uint256)') of $SUPPLY; a LATCH mint (id 1) draws from the same cap (test below)"
cast rpc anvil_setBalance $DEPLOYER 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $DEPLOYER $((5 * PRICE + 10000000)) >/dev/null
snd $DEPLOYER $BEM "approve(address,uint256)" $TRAN $((5 * PRICE + PF)) >/dev/null
M0=$(v $TRAN 'minted()(uint256)'); snd $DEPLOYER $TRAN "mint(uint256,uint256)" 1 5 >/dev/null; M1=$(v $TRAN 'minted()(uint256)')
[ $((M1 - M0)) -eq 5 ] && echo "      PASS  minting 5 LATCH raised minted() by 5, so NAND and LATCH share the cap" || echo "      FAIL  minted() moved by $((M1 - M0))"
echo "== what exhausting the supply would cost a stranger (everything not yet minted at $(bem $PRICE) BEM each)"
python3 - <<PY
supply=$SUPPLY; minted=$(v $TRAN 'minted()(uint256)'); price=$PRICE/1e8
print("   remaining %d x %.4f BEM = %.0f BEM; all BEM in existence is about 16,129 (read 2026-11-16)" % (supply-minted, price, (supply-minted)*price))
PY
echo "== pool price now"
cast call $POOL 'slot0()(uint160,int24,uint16,uint16,uint16,uint8,bool)' --rpc-url $RPC | head -1 > /tmp/sqrt.out
python3 - <<PY
s=int(open('/tmp/sqrt.out').read().split()[0]); p=(s/2**96)**2   # token1 (WOKB, 18 dec) per token0 (BEM, 8 dec), raw
okb_per_bem=p*1e8/1e18; print("   about %.4f OKB per BEM (spot, before fee and price impact)" % okb_per_bem)
open('/tmp/okbperbem','w').write(str(okb_per_bem))
PY
echo "export PNUM=$COUNT TRAN=$TRAN CIRC=$CIRC"
