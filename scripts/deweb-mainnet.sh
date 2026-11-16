#!/usr/bin/env bash
# The DeWEB steps on X Layer MAINNET (or a fork, for rehearsal). You sign every transaction yourself with a Foundry keystore;
# nothing here reads or stores a key. Every sending step shows the call, the OKB value and the gas estimate, then waits for "yes".
#   export ADDR=0x<signing wallet> ACCOUNT=<keystore name> PNUM=<processor number> ID=<host circuit id from the tape-out receipt>
#   bash scripts/deweb-mainnet.sh preflight          read-only: everything about the host circuit, the fees and the stores
#   bash scripts/deweb-mainnet.sh open               open the host circuit's container (0.08 OKB, once)      [holder]
#   bash scripts/deweb-mainnet.sh publish            write the built site (web/dist) to the chain             [holder or operator]
#   bash scripts/deweb-mainnet.sh bind [MONTHS]      activate the name; RE-READS monthlyFee() and shows it    [holder]
#   bash scripts/deweb-mainnet.sh transfer 0xTo      hand the host circuit to another account                  [holder]
#   bash scripts/deweb-mainnet.sh operator 0xOp SEC  appoint an operator for SEC seconds (3600 = one hour)    [holder]
#   bash scripts/deweb-mainnet.sh verify             read the site back from the chain and compare with web/dist
# Rehearsal on a fork: RPC=http://127.0.0.1:PORT SIGN="--unlocked" bash scripts/deweb-mainnet.sh ...
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
RPC=${RPC:-https://rpc.xlayer.tech}
: "${PNUM:?set PNUM to the processor number}"; : "${ID:?set ID to the host circuit id, as returned by the tape-out receipt}"
F=0x1f09DAeFA827f02CBb40967cc91b259763760761; OPEN=0x536add8f30f03b69f6fbf29d425a816a0dc50106
REGS=0xd6EFb7adCc9c83dC4924ad56f6a8e4e969b9ADB6; BIND=0x68809fd2fb343aa57d0aeb7f33defe477c9666f9
v(){ cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
okb(){ python3 -c "print('%.8f OKB' % ($1/1e18))"; }
CMD=${1:-}; shift || true
CIRC=$(v $F 'cpuAt(uint256)(address)' $PNUM); CONTAINER=$(v $OPEN 'accountOf(address,uint256)(address)' $CIRC $ID)
NAME="$ID.2.$PNUM.tape"; URL="https://$ID-2-$PNUM.tapekit.org/"
if [ "$CMD" != preflight ] && [ "$CMD" != verify ]; then : "${ADDR:?set ADDR to the address of the signing wallet}"; : "${ACCOUNT:=}"; [ -n "${SIGN:-}" ] || : "${ACCOUNT:?set ACCOUNT to the name of your Foundry keystore (cast wallet list)}"; fi
[ "$(cast chain-id --rpc-url $RPC)" = 196 ] || { echo "STOP: chain id is not 196"; exit 1; }
GP=$(cast gas-price --rpc-url $RPC)

confirm(){ # confirm <description> <value-wei> <to> <sig> [args...]
  local desc=$1 value=$2 to=$3 sig=$4; shift 4
  echo; echo "=== $desc"; echo "to:        $to"; echo "function:  $sig"; echo "args:      $*"; echo "OKB value: $(okb $value)"
  cast call $to "$sig" "$@" --value $value --from $ADDR --rpc-url $RPC >/dev/null && echo "simulation: OK (the call succeeds from $ADDR right now)"
  local gas; gas=$(cast estimate $to "$sig" "$@" --value $value --from $ADDR --rpc-url $RPC)
  echo "gas est:   $gas  x  gas price $GP wei  =  $(okb $((gas*GP)))  (plus the OKB value above)"
  read -r -p "Type yes to sign and send: " a; [ "$a" = yes ] || { echo aborted; exit 1; }
  LAST=$(cast send $to "$sig" "$@" --value $value --from $ADDR ${SIGN:---account $ACCOUNT} --rpc-url $RPC --json)
  echo "sent: $(echo "$LAST" | python3 -c 'import sys,json;print(json.load(sys.stdin)["transactionHash"])')"
}

case $CMD in
preflight)
  echo "name $NAME   container $CONTAINER   gateway URL $URL"
  echo "processor $CIRC; circuit #$ID holder: $(v $CIRC 'ownerOf(uint256)(address)' $ID 2>/dev/null || echo 'DOES NOT EXIST')"
  echo "container opened: $(v $OPEN 'isOpened(address,uint256)(bool)' $CIRC $ID)   (opening costs $(okb $(v $OPEN 'FEE()(uint256)')))"
  echo "monthlyFee() now: $(v $BIND 'monthlyFee()(uint256)') wei   activated now: name $(v $BIND 'isLive(string,address)(bool)' "$NAME" $CONTAINER), container $(v $BIND 'isContainerLive(address)(bool)' $CONTAINER)"
  echo "files already on chain: $(v $REGS 'pathCount(address)(uint256)' $CONTAINER)"
  node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run | tail -3
  node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC | grep -E "implementation|exists" ;;
open)  confirm "Open the container of circuit #$ID (once)" $(v $OPEN 'FEE()(uint256)') $OPEN "open(address,uint256)" $CIRC $ID ;;
publish)
  node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC --dry-run
  echo "Each transaction below is signed by $ADDR${SIGN:+ (rehearsal: unlocked)}; cast will ask for the keystore password for each one."
  read -r -p "Type yes to publish: " a; [ "$a" = yes ] || { echo aborted; exit 1; }
  node scripts/deweb-publish.mjs --dir web/dist --container $CONTAINER --rpc $RPC -- --from $ADDR ${SIGN:---account $ACCOUNT} ;;
bind)
  MONTHS=${1:-1}
  FEE1=$(v $BIND 'monthlyFee()(uint256)')
  echo "################################################################"
  echo "# monthlyFee() read just now:  $FEE1 wei  ($(okb $FEE1) per 30 days)"
  echo "# months: $MONTHS   value to send: $(okb $((MONTHS * FEE1)))   (it is 0 if the fee is still unset, and that is allowed)"
  echo "################################################################"
  read -r -p "Type the monthlyFee in wei exactly as shown to continue: " typed; [ "$typed" = "$FEE1" ] || { echo "does not match; aborted"; exit 1; }
  FEE2=$(v $BIND 'monthlyFee()(uint256)'); [ "$FEE2" = "$FEE1" ] || { echo "STOP: the fee changed from $FEE1 to $FEE2 while you were typing. Run again."; exit 1; }
  confirm "Activate $NAME for $MONTHS month(s) at the fee shown above" $((MONTHS * FEE1)) $BIND "bind(string,address,uint256)" "$NAME" $CONTAINER $MONTHS ;;
transfer)
  TO=${1:?usage: transfer 0xTo}
  [ "$(echo $TO | tr A-F a-f)" != "$(echo $ADDR | tr A-F a-f)" ] || { echo "STOP: that is the signing wallet itself"; exit 1; }
  echo "Handing circuit #$ID of processor $PNUM (which controls $URL) from $ADDR to $TO. Whoever holds it controls every byte the site shows."
  echo "Check that $TO is the account you intend and that you control it (MetaMask: copy the address from the extension, do not retype it)."
  confirm "Transfer host circuit #$ID to $TO" 0 $CIRC "transferFrom(address,address,uint256)" $ADDR $TO $ID ;;
operator)
  OP=${1:?usage: operator 0xOperator SECONDS}; SEC=${2:?usage: operator 0xOperator SECONDS}
  [ "$SEC" -le 86400 ] || { echo "STOP: more than a day. Keep operator windows short."; exit 1; }
  echo "The operator can rewrite ANY file of the site (including the payment screen) until $SEC seconds from now, and cannot bind, transfer or appoint others."
  confirm "Appoint $OP as operator of the site for $SEC seconds" 0 $REGS "setOperator(address,address,uint256)" $CONTAINER $OP $SEC ;;
verify)
  node scripts/deweb-check.mjs --processor-number $PNUM --token-id $ID --rpc $RPC --dir web/dist
  echo "Open $URL once it shows (reads are pinned two blocks behind). Then run: node scripts/mirror-check.mjs --url <mirror url> --dir web/dist" ;;
*) sed -n 2,14p "$0"; exit 2 ;;
esac
