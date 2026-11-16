#!/usr/bin/env bash
# The real launch sequence on an anvil FORK of X Layer: create the processor, then for each circuit: mint exactly its gate count,
# tape it out, withdraw the proceeds, repeat. Reports the BEM balance at every step and the peak BEM that must be held.
# Also compares the cost of creating a processor with a 1,000,000 and a 2,000,000 supply. Nothing touches mainnet.
#   usage: bash scripts/processor-sequence-fork.sh [NAME] [SYMBOL] [SUPPLY] [PRICE_BASE_UNITS]
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
NAME=${1:-Every Case}; SYMBOL=${2:-CASE}; SUPPLY=${3:-2000000}; PRICE=${4:-500000}
STORY="${STORY:-Every Case publishes legal rules as small logic circuits. For each rule, the full table of cases is public and anyone can check it. Anyone can add a circuit to this collection, so a circuit here is a recognised rule only if the Every Case registry lists it. Check the registry, not the collection.}"
PORT=8585; RPC=http://127.0.0.1:$PORT; F=0x1f09DAeFA827f02CBb40967cc91b259763760761; BEM_HOLDER=0x571d447f4f24688eC35Ccf07f1D6993655F6aF15
fresh(){ echo "0x$(cast keccak "$1" | cut -c27-66)"; }
DEP=$(fresh seq-deployer)
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
snd(){ cast send --unlocked --from "$1" --rpc-url $RPC --json "${@:2}"; }
bem(){ python3 -c "print('%.8f' % ($1/1e8))"; }
gasof(){ python3 -c "import sys,json;print(int(json.load(sys.stdin)['gasUsed'],16))"; }
pkill -f "anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT" 2>/dev/null || true; sleep 1
(anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --port $PORT --silent >/tmp/seq-anvil.log 2>&1 &)
for i in $(seq 1 30); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
for a in $DEP $BEM_HOLDER; do cast rpc anvil_setBalance $a 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null; cast rpc anvil_impersonateAccount $a --rpc-url $RPC >/dev/null; done
BEM=$(v $F 'bem()(address)'); DFEE=$(v $F 'deployFee()(uint256)'); PF=0
# circuits to launch, in order: the site host (6 gates), then the rules
declare -a LABEL NETLIST NIN NOUT GATES
LABEL+=("site host (toy)"); NETLIST+=("$(node spike/toy.mjs | awk '/^netlist/{print $2}')"); NIN+=(3); NOUT+=(1)
for r in ndpc-registration-nigeria notice-to-quit-lagos; do
  LABEL+=("$r"); NETLIST+=("$(node -e "process.stdout.write(require('./build/$r/compiled.json').netlist)")"); NIN+=($(node -e "process.stdout.write(String(require('./build/$r/compiled.json').nIn))")); NOUT+=($(node -e "process.stdout.write(String(require('./build/$r/compiled.json').nOut))"))
done
for i in "${!NETLIST[@]}"; do n=${NETLIST[$i]}; GATES+=($(( (${#n} - 2) / 14 ))); done   # 7 bytes per NAND record
snd $BEM_HOLDER $BEM "transfer(address,uint256)" $DEP 1000000000 >/dev/null   # 10 BEM, plenty, so nothing limits the trace; the real need is computed below
START=$(v $BEM 'balanceOf(address)(uint256)' $DEP)

echo "== does a bigger supply cost more to create? (two probe processors, same deploy fee)"
for S in 1000000 2000000 100000000; do
  snd $DEP $BEM "approve(address,uint256)" $F $DFEE >/dev/null
  G=$(snd $DEP $F "createCPU(string,string,string,uint256,uint256)" "probe" "PRB" "probe" $S $PRICE | gasof)
  echo "   supply $S: createCPU gas $G, BEM paid $(bem $DFEE)"
done
echo "== the real creation: name \"$NAME\", symbol $SYMBOL, supply $SUPPLY, price $(bem $PRICE) BEM"
COUNT=$(v $F 'cpuCount()(uint256)')
B0=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
snd $DEP $BEM "approve(address,uint256)" $F $DFEE >/dev/null
R=$(snd $DEP $F "createCPU(string,string,string,uint256,uint256)" "$NAME" "$SYMBOL" "$STORY" $SUPPLY $PRICE)
read CIRC TRAN <<< "$(echo "$R" | node spike/rcpt.mjs created $F)"
PF=$(v $TRAN 'protocolFee()(uint256)')
echo "   processor number $COUNT; protocol fee per mint call $(bem $PF) BEM; story length $(echo -n "$STORY" | wc -c) bytes"
TOPIC=$(cast keccak "TapedOut(uint256,address,uint32,uint32)"); TFEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)')
printf "\n%-30s %6s %14s %14s %14s %14s\n" circuit gates "balance start" "after mint" "after tapeout" "after withdraw"
MIN=$B0; TOTALFEES=0
snd $DEP $BEM "approve(address,uint256)" $TRAN 100000000000 >/dev/null
for i in "${!NETLIST[@]}"; do
  G=${GATES[$i]}; COST=$((G * PRICE + PF)); BS=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
  snd $DEP $TRAN "mint(uint256,uint256)" 0 $G >/dev/null; BM=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
  CID=$(snd $DEP $CIRC "tapeout(bytes,uint32,uint32)" ${NETLIST[$i]} ${NIN[$i]} ${NOUT[$i]} --value $TFEE | node spike/rcpt.mjs tapedout $TOPIC); BT=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
  snd $DEP $TRAN "withdraw()" >/dev/null; BW=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
  printf "%-30s %6s %14s %14s %14s %14s   (circuit id #%s, minted %s x %s + fee %s)\n" "${LABEL[$i]}" $G $(bem $BS) $(bem $BM) $(bem $BT) $(bem $BW) $CID $G $(bem $PRICE) $(bem $PF)
  [ $BM -lt $MIN ] && MIN=$BM
done
BEND=$(v $BEM 'balanceOf(address)(uint256)' $DEP)
echo
echo "BEM the deployer must HOLD before creation so the sequence never runs short:"
python3 - <<PY
dfee=$DFEE/1e8; price=$PRICE/1e8; pf=$PF/1e8; gates=[$(IFS=,; echo "${GATES[*]}")]
peak_mint=max(g*price+pf for g in gates)
print("   deploy fee               %.8f BEM" % dfee)
print("   largest single mint      %.8f BEM  (%d gates x %.4f + %.2f)" % (peak_mint, max(gates), price, pf))
print("   => hold at least         %.8f BEM  (MEASURED: the lowest point of the whole sequence, which includes the protocol fee of every earlier mint, since those are not refunded)" % (($B0-$MIN)/1e8))
print("   NET BEM spent in total   %.8f BEM  (deploy fee + %d protocol fees)" % (($B0-$BEND)/1e8, len(gates)))
PY
echo "   OKB: tape-out fee $(python3 -c "print('%.4f' % ($TFEE/1e18))") x ${#NETLIST[@]} circuits = $(python3 -c "print('%.4f' % ($TFEE*${#NETLIST[@]}/1e18))") OKB, plus gas (tiny)"
echo "export PNUM=$COUNT"
