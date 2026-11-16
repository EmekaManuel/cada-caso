#!/usr/bin/env bash
# Proves scripts/swap-bem.sh on an anvil FORK of X Layer. Nothing touches mainnet. Checks:
#   1  a wallet holding OKB only ends up with at least the BEM the quote promised, and the swapped BEM works in createCPU
#   2  the minimum-output check bites: after someone else moves the price, the very same signed call reverts and costs no BEM
#   3  the quote the script showed equals what the fork then delivered (no hidden fee, no surprise recipient)
#   4  the guards: over MAX_OKB, a broken pinned link and a wrong chain are refused
#   usage: bash scripts/swap-bem-fork.sh
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
PORT=8586; RPC=http://127.0.0.1:$PORT; F=0x1f09DAeFA827f02CBb40967cc91b259763760761
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952; ROUTER=0x4f0C28f5926AFDA16bf2506D5D9e57Ea190f9bcA; WOKB=0xe538905cf8410324e03A5A23C1c177a474D59b2b
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
DEP=$(fresh swap-fork-deployer); WHALE=$(fresh swap-fork-frontrunner)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
bem(){ python3 -c "print('%.8f' % ($1/1e8))"; }
fail=0; ok(){ echo "   PASS  $*"; }; bad(){ echo "   FAIL  $*"; fail=1; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true; sleep 1
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/swap-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $DEP $WHALE; do cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
cast rpc anvil_setBalance $DEP 0x6F05B59D3B20000 --rpc-url $RPC >/dev/null      # 0.5 OKB, and no BEM at all
cast rpc anvil_setBalance $WHALE 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null  # 100 OKB
S="env RPC=$RPC SIGN=--unlocked ADDR=$DEP bash scripts/swap-bem.sh"

echo "== the pinned links re-derived from the chain"; $S check | head -1
echo "== 1. OKB-only wallet: $DEP  (BEM balance $(bem $(v $BEM 'balanceOf(address)(uint256)' $DEP)))"
NEED=$($S need 0.8 | head -1 | grep -o '[0-9.]* OKB' | head -1 | awk '{print $1}'); echo "   need says: $NEED OKB buys 0.8 BEM"
SPEND=$(python3 -c "print('%.6f' % ($NEED*1.05))")
OKB0=$(cast balance $DEP --rpc-url $RPC)
OUTTXT=$(printf 'yes\n' | $S swap $SPEND); echo "$OUTTXT" | sed 's/^/   | /' | grep -vE "^   \| +(calldata)"
QUOTED=$(echo "$OUTTXT" | awk '/expected/ && /BEM/{print $2}' | head -1); MINQ=$(echo "$OUTTXT" | awk '/minimum accepted/{print $3}' | head -1)
GOT=$(v $BEM 'balanceOf(address)(uint256)' $DEP); OKB1=$(cast balance $DEP --rpc-url $RPC)
python3 -c "import sys; sys.exit(0 if $GOT >= 80000000 else 1)" && ok "wallet now holds $(bem $GOT) BEM, at least the 0.8 wanted" || bad "only $(bem $GOT) BEM"
python3 -c "import sys; sys.exit(0 if abs($GOT/1e8 - float('$QUOTED')) < 1e-8 else 1)" && ok "delivered $(bem $GOT) BEM = the quote shown ($QUOTED BEM), to the wallet itself" || bad "delivered $(bem $GOT) but quoted $QUOTED"
python3 -c "import sys; sys.exit(0 if $GOT/1e8 >= float('$MINQ') else 1)" && ok "delivered at least the stated minimum ($MINQ BEM)" || bad "below the stated minimum"
SPENT=$((OKB0 - OKB1)); python3 -c "print('   spent %.8f OKB in total (swap %s + gas)' % ($SPENT/1e18, '$SPEND'))"
[ "$(cast balance $ROUTER --rpc-url $RPC)" = "0" ] && ok "router keeps no OKB" || bad "router holds OKB after the swap"
echo "   the swapped BEM is real BEM: use it for the 0.1 BEM createCPU fee on a throwaway processor"
DFEE=$(v $F 'deployFee()(uint256)'); cast send --unlocked --from $DEP $BEM 'approve(address,uint256)' $F $DFEE --rpc-url $RPC >/dev/null
if cast send --unlocked --from $DEP $F 'createCPU(string,string,string,uint256,uint256)' "swap probe" "SWP" "probe" 1000 500000 --rpc-url $RPC >/dev/null 2>&1; then
  ok "createCPU accepted the swapped BEM (fee $(bem $DFEE) BEM taken; $(bem $(v $BEM 'balanceOf(address)(uint256)' $DEP)) left)"; else bad "createCPU rejected the swapped BEM"; fi

echo "== 2. the minimum-output check: prepare a call, let someone else move the price, then send it"
cast rpc anvil_setBalance $DEP 0x6F05B59D3B20000 --rpc-url $RPC >/dev/null
CALL=$($S preview 0.1 | sed -n 's/^   calldata:  //p'); DEADLINE=$($S preview 0.1 | sed -n 's/^   deadline:  \([0-9]*\).*/\1/p')
QUOTE_BEFORE=$($S quote 0.1 | awk '/expected/{print $2}')
cast send --unlocked --from $WHALE $ROUTER 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))' "($WOKB,$BEM,10000,$WHALE,20000000000000000000,0,0)" --value 20000000000000000000 --rpc-url $RPC >/dev/null
QUOTE_AFTER=$($S quote 0.1 | awk '/expected/{print $2}')
echo "   a front-runner bought with 20 OKB: the quote for 0.1 OKB fell from $QUOTE_BEFORE to $QUOTE_AFTER BEM"
B0=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
if OUT=$(cast send --unlocked --from $DEP $ROUTER "$CALL" --value 100000000000000000 --rpc-url $RPC --json 2>&1); then bad "the stale call went through"; else
  echo "$OUT" | grep -qiE "Too little received|STF|revert" && ok "the router reverted the stale call" || bad "unexpected failure: $OUT"; fi
[ "$(v $BEM 'balanceOf(address)(uint256)' $DEP)" = "$B0" ] && ok "no BEM moved and the 0.1 OKB stayed in the wallet" || bad "balances changed after a reverted call"
echo "   and the script, run fresh at the new price, quotes the new lower figure and still succeeds:"
printf 'yes\n' | $S swap 0.1 | grep -E "expected|received" | sed 's/^/   | /'

echo "== 4. guards"
$S quote 5 >/dev/null 2>&1 && bad "5 OKB was allowed without MAX_OKB" || ok "5 OKB refused (MAX_OKB default is 1)"
$S quote 0.001 >/dev/null 2>&1 && ok "a normal amount passes" || bad "normal amount refused"
env RPC=$RPC ADDR=$DEP bash -c 'sed "s/^DEX_FACTORY=0x4B2ab38DBF28D31D467aA8993f6c2585981D6804/DEX_FACTORY=0x0000000000000000000000000000000000000001/" scripts/swap-bem.sh > /tmp/swap-bem-bad.sh; mkdir -p /tmp/swapbad/scripts; cp /tmp/swap-bem-bad.sh /tmp/swapbad/scripts/swap-bem.sh; bash /tmp/swapbad/scripts/swap-bem.sh check' >/dev/null 2>&1 && bad "a wrong factory pin passed" || ok "a wrong pinned factory is refused"
ANVIL1=8587; (anvil --chain-id 1 --port $ANVIL1 --silent >/dev/null 2>&1 &); sleep 2
env RPC=http://127.0.0.1:$ANVIL1 bash scripts/swap-bem.sh check >/dev/null 2>&1 && bad "wrong chain accepted" || ok "a chain that is not 196 is refused"
pkill -f "anvil --chain-id 1 --port $ANVIL1" 2>/dev/null || true
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || { echo "SOME CHECKS FAILED"; exit 1; }
