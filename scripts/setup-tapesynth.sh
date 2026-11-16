#!/usr/bin/env bash
# Fetches TapeSynth at a pinned commit and builds only the synthesis packages (no server, no CLI, no network calls at runtime).
# Dependencies install with --ignore-scripts. TapeSynth's CLI needs a TapeKit submodule for `site verify`; we do not use that.
set -eu
PIN=020d201
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST=$ROOT/tools/tapesynth
[ -d "$DEST/.git" ] || git clone -q https://github.com/Cheeeeez/tapesynth "$DEST"
git -C "$DEST" checkout -q $PIN
cd "$DEST"
npm ci --ignore-scripts --no-audit --no-fund >/dev/null
npx tsc -b packages/core packages/synth
echo "TapeSynth $(git rev-parse --short HEAD) built"
