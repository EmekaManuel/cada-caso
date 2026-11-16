#!/usr/bin/env bash
# Stage 2 spike on X Layer MAINNET. Every step shows the exact call, a simulation and the cost, then waits for "yes".
# You sign with your own Foundry keystore (cast prompts for its password). Nothing here reads or stores a key.
#
#   export ADDR=0xYourAddress           # the address of the keystore account
#   export ACCOUNT=<your keystore name> # see `cast wallet list`
#   bash spike/mainnet.sh preflight     # read-only, sends nothing
#   bash spike/mainnet.sh approve-factory | create | approve-mint | mint | tapeout | verify
set -eu
D=$(cd "$(dirname "$0")" && pwd)
RPC=${RPC:-https://rpc.xlayer.tech}
: "${ACCOUNT:?set ACCOUNT to the name of your Foundry keystore (cast wallet list)}"
: "${ADDR:?set ADDR to the address of your keystore account}"
F=0x1f09DAeFA827f02CBb40967cc91b259763760761
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952
STATE=${STATE:-$D/state.mainnet.env}
NAME="SPIKE-TEST-DELETE-ME"; SYMBOL="SPIKE"; STORY="Throwaway processor for a chain test. Not a product. Holds no legal content."
SUPPLY=1000; PRICE=100000; NAND_COUNT=6   # PRICE is in BEM base units (8 decimals): 0.001 BEM per transistor
NL=$(node $D/toy.mjs | awk '/^netlist/{print $2}')
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
okb(){ python3 -c "print('%.9f OKB' % ($1/1e18))"; }
bem(){ python3 -c "print('%.8f BEM' % ($1/1e8))"; }
[ -f $STATE ] && . $STATE || true
case ${1:-} in preflight|approve-factory|create|approve-mint|mint|tapeout|verify)
  LIVE_BEM=$(cast call $F 'bem()(address)' --rpc-url $RPC)
  [ "$(echo $LIVE_BEM | tr A-F a-f)" = "$(echo $BEM | tr A-F a-f)" ] || { echo "STOP: factory.bem() is $LIVE_BEM, not the pinned $BEM. Re-verify docs/TAPEOUT.md section 9.2."; exit 1; } ;;
esac
GP=$(cast gas-price --rpc-url $RPC)

# confirm <description> <value-wei> <to> <sig> [args...]  -> simulates, estimates, asks, sends, prints receipt facts
confirm(){
  local desc=$1 value=$2 to=$3 sig=$4; shift 4
  echo; echo "=== $desc"
  echo "to:        $to"; echo "function:  $sig"; echo "args:      $*"; echo "OKB value: $(okb $value)"
  cast call $to "$sig" "$@" --value $value --from $ADDR --rpc-url $RPC >/dev/null && echo "simulation: OK (eth_call from your address succeeds now)"
  local gas; gas=$(cast estimate $to "$sig" "$@" --value $value --from $ADDR --rpc-url $RPC)
  echo "gas est:   $gas  x  gas price $GP wei  =  $(okb $((gas*GP)))  (plus the OKB value above)"
  read -r -p "Type yes to sign and send: " a; [ "$a" = yes ] || { echo aborted; exit 1; }
  LAST=$(cast send $to "$sig" "$@" --value $value --from $ADDR ${SIGN:---account $ACCOUNT} --rpc-url $RPC --json)
  echo "$LAST" | node $D/rcpt.mjs gas | sed 's/^/gas used: /'
  echo "tx: https://www.oklink.com/xlayer/tx/$(echo "$LAST" | python3 -c 'import sys,json;print(json.load(sys.stdin)["transactionHash"])')"
}

case ${1:-} in
preflight)
  echo "chain id: $(cast chain-id --rpc-url $RPC) (expect 196)   gas price: $GP wei"
  echo "factory.bem() = $LIVE_BEM (matches the pinned token)"
  DEPLOY=$(v $F 'deployFee()(uint256)'); PF=$(v $F 'protocolFee()(uint256)')
  echo "your OKB:  $(okb $(cast balance $ADDR --rpc-url $RPC))"
  echo "your BEM:  $(bem $(v $BEM 'balanceOf(address)(uint256)' $ADDR))"
  echo "your address has code? $(cast code $ADDR --rpc-url $RPC | head -c 20)   (anything but 0x means a smart-wallet/7702 delegation; it could not receive ERC-1155 transistors)"
  echo "live fees: createCPU deployFee $(bem $DEPLOY), per-mint protocolFee $(bem $PF), MAX_MINT_PRICE $(bem $(v $F 'MAX_MINT_PRICE()(uint256)'))"
  NEED=$((DEPLOY + NAND_COUNT*PRICE + PF))
  echo "this spike needs about: $(bem $NEED) (deploy $(bem $DEPLOY) + mint $(bem $((NAND_COUNT*PRICE+PF))); the 6 x price part comes back to you with withdraw) and 0.0013 OKB tape-out fee + gas under 0.0001 OKB"
  ;;
approve-factory)
  confirm "1/5 Allow the factory to take the processor deploy fee in BEM" 0 $BEM "approve(address,uint256)" $F $(v $F 'deployFee()(uint256)') ;;
create)
  confirm "2/5 Create the throwaway processor (name is permanent)" 0 $F "createCPU(string,string,string,uint256,uint256)" "$NAME" "$SYMBOL" "$STORY" $SUPPLY $PRICE
  read CIRC TRAN <<< "$(echo "$LAST" | node $D/rcpt.mjs created $F)"
  printf 'CIRC=%s\nTRAN=%s\n' $CIRC $TRAN > $STATE; echo "processor (circuits) = $CIRC"; echo "transistors          = $TRAN"; echo "saved to $STATE" ;;
approve-mint)
  : "${TRAN:?run create first}"
  confirm "3/5 Allow the transistor contract to take the mint cost in BEM" 0 $BEM "approve(address,uint256)" $TRAN $((NAND_COUNT*PRICE + $(v $TRAN 'protocolFee()(uint256)'))) ;;
mint)
  : "${TRAN:?run create first}"
  confirm "4/5 Mint $NAND_COUNT NAND transistors (id 0), paid in BEM" 0 $TRAN "mint(uint256,uint256)" 0 $NAND_COUNT ;;
tapeout)
  : "${CIRC:?run create first}"
  FEE=$(v $CIRC 'TAPEOUT_FEE()(uint256)'); echo "TAPEOUT_FEE read live from the new processor: $(okb $FEE)"
  confirm "5/5 Tape out the 3-input majority circuit (6 NAND, burns 6 transistors)" $FEE $CIRC "tapeout(bytes,uint32,uint32)" $NL 3 1
  ID=$(echo "$LAST" | node $D/rcpt.mjs tapedout $(cast keccak "TapedOut(uint256,address,uint32,uint32)"))
  echo "circuit id from the receipt = $ID"; printf 'ID=%s\n' $ID >> $STATE ;;
verify)
  : "${CIRC:?}"; : "${ID:?}"
  echo "circuitInfo: $(cast call $CIRC 'circuitInfo(uint256)(uint32,uint32,uint32,uint32)' $ID --rpc-url $RPC | tr '\n' ' ')"
  echo "netlist stored equals submitted: $([ "$(cast call $CIRC 'netlist(uint256)(bytes)' $ID --rpc-url $RPC)" = "$NL" ] && echo yes || echo NO)"
  node $D/check-page-logic.mjs $RPC $CIRC $ID ;;
*) sed -n 2,10p "$0" ;;
esac
