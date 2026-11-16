#!/usr/bin/env bash
# Buy BEM with OKB on X Layer through the BEM/WOKB pool, so the deployer can be funded with OKB only.
# You sign with your own Foundry keystore; nothing here reads or stores a key. The sending step shows the call, the OKB value,
# the gas, the expected BEM and the minimum BEM it will accept, then waits for "yes".
#
#   export ADDR=0x<signing wallet> ACCOUNT=<keystore name>        (ADDR is also the address that receives the BEM)
#   bash scripts/swap-bem.sh check                  read-only: every pinned address is re-derived from the chain; sends nothing
#   bash scripts/swap-bem.sh need 0.8               read-only: how much OKB buys 0.8 BEM right now (quoted, fee and impact included)
#   bash scripts/swap-bem.sh quote 0.1              read-only: what 0.1 OKB buys right now, spot price, impact, minimum accepted
#   bash scripts/swap-bem.sh preview 0.1            read-only: the exact call, value, gas and expected BEM, as swap would show them
#   bash scripts/swap-bem.sh swap 0.1               the same, then asks "yes" and sends
# Options (environment): SLIPPAGE_BPS (default 100 = 1%: the least BEM accepted is the quote minus this), DEADLINE_SEC (default 1800),
#   MAX_OKB (default 1: refuses to spend more than this in one swap). Rehearsal on a fork: RPC=http://127.0.0.1:PORT SIGN="--unlocked".
#
# How the router was identified, and why it is trusted, is in docs/TAPEOUT.md section 9.3. The addresses below are pinned, and
# `check` (run first by every command) re-derives the links between them from the chain and stops if any link is broken.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
RPC=${RPC:-https://rpc.xlayer.tech}
TAPEOUT_FACTORY=0x1f09DAeFA827f02CBb40967cc91b259763760761          # its bem() is the BEM token (docs/TAPEOUT.md 9.2)
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952
WOKB=0xe538905cf8410324e03A5A23C1c177a474D59b2b
DEX_FACTORY=0x4B2ab38DBF28D31D467aA8993f6c2585981D6804             # Uniswap v3-style factory that created the pool
POOL=0x2CcF8aa17F5DF9Fb5D51C9de12135a913fF29f7A                    # BEM/WOKB, 1% fee
ROUTER=0x4f0C28f5926AFDA16bf2506D5D9e57Ea190f9bcA                  # SwapRouter02 wired to DEX_FACTORY; real swaps in this pool go through it
QUOTER=0xd1b797D92d87B688193A2B976eFc8D577D204343                  # QuoterV2 wired to DEX_FACTORY
FEE=10000
SLIPPAGE_BPS=${SLIPPAGE_BPS:-100}; DEADLINE_SEC=${DEADLINE_SEC:-1800}; MAX_OKB=${MAX_OKB:-1}

lc(){ echo "$1" | tr 'A-F' 'a-f'; }
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
okb(){ python3 -c "print('%.8f OKB' % ($1/1e18))"; }
bem(){ python3 -c "print('%.8f BEM' % ($1/1e8))"; }
same(){ [ "$(lc "$1")" = "$(lc "$2")" ] || { echo "STOP: $3 (got $1, expected $2)"; exit 1; }; }
die(){ echo "STOP: $*"; exit 1; }

check(){
  [ "$(cast chain-id --rpc-url $RPC)" = 196 ] || die "chain id is not 196 (X Layer)"
  for c in $ROUTER $QUOTER $POOL $DEX_FACTORY; do [ "$(cast codesize $c --rpc-url $RPC)" -gt 0 ] || die "no contract code at $c"; done
  same "$(v $TAPEOUT_FACTORY 'bem()(address)')" $BEM "the TapeOut factory's bem() is not the pinned BEM token"
  same "$(v $ROUTER 'factory()(address)')" $DEX_FACTORY "the router is not wired to the pool's factory"
  same "$(v $ROUTER 'WETH9()(address)')" $WOKB "the router's wrapped native token is not WOKB"
  same "$(v $QUOTER 'factory()(address)')" $DEX_FACTORY "the quoter is not wired to the pool's factory"
  same "$(v $DEX_FACTORY 'getPool(address,address,uint24)(address)' $BEM $WOKB $FEE)" $POOL "the factory's BEM/WOKB 1% pool is not the pinned pool"
  same "$(v $POOL 'factory()(address)')" $DEX_FACTORY "the pool does not belong to the factory"
  same "$(v $POOL 'token0()(address)')" $BEM "pool token0 is not BEM"; same "$(v $POOL 'token1()(address)')" $WOKB "pool token1 is not WOKB"
  same "$(v $POOL 'fee()(uint24)')" $FEE "pool fee is not 1%"
  [ "$(v $BEM 'decimals()(uint8)')" = 8 ] || die "BEM does not have 8 decimals"
}

spot(){ # OKB per 1 BEM from the pool's slot0 (raw price token1/token0, scaled for 18 vs 8 decimals)
  python3 -c "
s=int('$(cast call $POOL 'slot0()(uint160,int24,uint16,uint16,uint16,uint8,bool)' --rpc-url $RPC | head -1 | awk '{print $1}')')
print(repr((s/2**96)**2*1e8/1e18))"
}
quote_in(){ # quote_in <wei in> -> BEM base units out (QuoterV2 simulates the swap against the live pool)
  cast call $QUOTER 'quoteExactInputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)' "($WOKB,$BEM,$1,$FEE,0)" --rpc-url $RPC | head -1 | awk '{print $1}'
}
quote_out(){ # quote_out <BEM base units wanted> -> wei in
  cast call $QUOTER 'quoteExactOutputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)' "($WOKB,$BEM,$1,$FEE,0)" --rpc-url $RPC | head -1 | awk '{print $1}'
}
to_wei(){ cast to-wei "$1" ether; }

# analyse <wei in>: sets OUT (quoted BEM base units), MIN (least accepted), prints the figures
analyse(){
  AMT=$1; [ "$AMT" -gt 0 ] || die "amount must be above zero"
  python3 -c "import sys; sys.exit(0 if $AMT <= $MAX_OKB*10**18 else 1)" || die "$(okb $AMT) is more than MAX_OKB=$MAX_OKB OKB; raise MAX_OKB only if you mean it"
  OUT=$(quote_in $AMT); [ "$OUT" -gt 0 ] || die "the quoter returned no BEM"
  MIN=$(python3 -c "print($OUT * (10000 - $SLIPPAGE_BPS) // 10000)")
  SPOT=$(spot)
  RC=0; python3 - "$AMT" "$OUT" "$MIN" "$SPOT" "$SLIPPAGE_BPS" <<'PY' || RC=$?
import sys
amt,out,mn,spot,sl=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),int(sys.argv[5])
eff=(amt/1e18)/(out/1e8)
print("   spend                 %.8f OKB" % (amt/1e18))
print("   expected              %.8f BEM  (QuoterV2 against the live pool, 1%% pool fee included)" % (out/1e8))
print("   minimum accepted      %.8f BEM  (quote less %.2f%%; the router reverts the whole swap below this)" % (mn/1e8, sl/100))
print("   pool spot price       %.6f OKB per BEM" % spot)
print("   effective price       %.6f OKB per BEM  (%.2f%% above spot: the 1%% fee plus price impact)" % (eff, (eff/spot-1)*100))
sys.exit(0 if eff/spot < 1.10 else 3)
PY
  [ $RC = 0 ] || die "the effective price is more than 10% above the pool's spot price. The pool is thin or moving; do not swap this amount."
}

# build <wei in> <min out> <recipient>: sets DEADLINE, INNER, CALLDATA (the exact calldata that will be sent)
build(){
  DEADLINE=$(( $(cast block latest --field timestamp --rpc-url $RPC) + DEADLINE_SEC ))
  # SwapRouter02.exactInputSingle: tokenIn = WOKB with OKB attached, so the router wraps it itself; the BEM goes straight to the recipient
  INNER=$(cast calldata 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))' "($WOKB,$BEM,$FEE,$3,$1,$2,0)")
  CALLDATA=$(cast calldata 'multicall(uint256,bytes[])' $DEADLINE "[$INNER]")
}

CMD=${1:-}; shift || true
case $CMD in
check) check; echo "OK: router $ROUTER, quoter $QUOTER and pool $POOL are all wired to factory $DEX_FACTORY; BEM and WOKB match; pool is 1% fee."
  echo "pool holds $(bem $(v $BEM 'balanceOf(address)(uint256)' $POOL)) and $(okb $(v $WOKB 'balanceOf(address)(uint256)' $POOL)) (WOKB)"; echo "spot $(spot) OKB per BEM" ;;
need)
  W=${1:?usage: need <BEM wanted, e.g. 0.8>}; check
  WANT=$(python3 -c "from decimal import Decimal as D; print(int(D('$W')*10**8))"); IN=$(quote_out $WANT)
  echo "to receive $(bem $WANT) the pool needs $(okb $IN) at the current price (fee and impact included)."
  echo "prices move: send a little more, for example $(python3 -c "print('%.4f' % ($IN/1e18*1.05))") OKB (5% headroom), and the swap command shows what that buys."
  echo "OKB for the rest of the launch is separate (container 0.08, tape-outs, gas); see docs/PROCESSOR-PROPOSAL.md." ;;
quote) check; analyse $(to_wei ${1:?usage: quote <OKB, e.g. 0.1>}) ;;
preview|swap)
  : "${ADDR:?set ADDR to the signing wallet (it also receives the BEM)}"; check
  AMT=$(to_wei ${1:?usage: $CMD <OKB, e.g. 0.1>}); echo "== $CMD"; analyse $AMT
  build $AMT $MIN $ADDR
  GP=$(cast gas-price --rpc-url $RPC); BAL=$(cast balance $ADDR --rpc-url $RPC)
  echo "   recipient of the BEM  $ADDR"; echo "   OKB balance there     $(okb $BAL)   BEM balance $(bem $(v $BEM 'balanceOf(address)(uint256)' $ADDR))"
  echo "   to:        $ROUTER  (SwapRouter02)"; echo "   function:  multicall(uint256 deadline, bytes[] data) with one exactInputSingle(WOKB -> BEM, fee $FEE, amountIn $AMT, amountOutMinimum $MIN)"
  echo "   deadline:  $DEADLINE  (now + ${DEADLINE_SEC}s)"; echo "   OKB value: $(okb $AMT)  ($AMT wei)"; echo "   calldata:  $CALLDATA"
  OVR=""; if [ "$BAL" -lt "$AMT" ]; then
    [ $CMD = preview ] || die "$ADDR holds $(okb $BAL), less than the $(okb $AMT) to spend. Fund it, then run again."
    OVR="--override-balance $ADDR:$((AMT + 10**18))"; echo "   (preview only: $ADDR is not funded yet, so the simulation below pretends it holds $(okb $((AMT + 10**18))))"
  fi
  cast call $ROUTER 'multicall(uint256,bytes[])' $DEADLINE "[$INNER]" --value $AMT --from $ADDR $OVR --rpc-url $RPC >/dev/null || die "the simulation reverted; nothing was sent"
  echo "   simulation: OK (the swap succeeds from $ADDR right now)"
  if [ -n "$OVR" ]; then   # cast estimate has no balance override, so ask the node directly (preview only)
    GAS=$(cast rpc eth_estimateGas "{\"from\":\"$ADDR\",\"to\":\"$ROUTER\",\"value\":\"0x$(printf %x $AMT)\",\"data\":\"$CALLDATA\"}" latest "{\"$ADDR\":{\"balance\":\"0x$(printf %x $((AMT + 10**18)))\"}}" --rpc-url $RPC | tr -d '"'); GAS=$((GAS))
  else GAS=$(cast estimate $ROUTER 'multicall(uint256,bytes[])' $DEADLINE "[$INNER]" --value $AMT --from $ADDR --rpc-url $RPC); fi
  echo "   gas est:   $GAS  x  gas price $GP wei  =  $(okb $((GAS*GP)))  (on top of the $(okb $AMT) spent)"
  echo "   TOTAL OKB out of the wallet, at most: $(okb $((AMT + GAS*GP)))"
  [ $CMD = swap ] || { echo "(preview: nothing was sent)"; exit 0; }
  : "${ACCOUNT:=}"; [ -n "${SIGN:-}" ] || : "${ACCOUNT:?set ACCOUNT to the name of your Foundry keystore (cast wallet list)}"
  read -r -p "Type yes to sign and send: " a; [ "$a" = yes ] || { echo aborted; exit 1; }
  B0=$(v $BEM 'balanceOf(address)(uint256)' $ADDR)
  R=$(cast send $ROUTER 'multicall(uint256,bytes[])' $DEADLINE "[$INNER]" --value $AMT --from $ADDR ${SIGN:---account $ACCOUNT} --rpc-url $RPC --json)
  echo "sent: $(echo "$R" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["transactionHash"], "status", d["status"], "gas used", int(d["gasUsed"],16))')"
  B1=$(v $BEM 'balanceOf(address)(uint256)' $ADDR); GOT=$((B1 - B0))
  echo "received: $(bem $GOT)   (expected $(bem $OUT), minimum $(bem $MIN))   BEM balance now $(bem $B1)"
  [ $GOT -ge $MIN ] || die "received less than the minimum; this should be impossible, because the router enforces it"
  ;;
*) sed -n 2,16p "$0"; exit 2 ;;
esac
