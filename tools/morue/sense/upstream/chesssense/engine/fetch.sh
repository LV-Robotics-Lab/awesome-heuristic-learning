#!/usr/bin/env bash
# Downloads the Stockfish 12 source (GPL v3) and, with the argument "net", its first official network. Checks both.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
[ -d build/sf12 ] || git -c advice.detachedHead=false clone -q --depth 1 --branch sf_12 https://github.com/official-stockfish/Stockfish.git build/sf12
[ "$(git -C build/sf12 rev-parse HEAD)" = c306d838697011da0a960758dde3f7ede6849060 ]
[ -z "$(git -C build/sf12 status --porcelain)" ]
echo "Stockfish 12 source is ready"
if [ "${1:-}" = net ]; then
  NET=build/nn-82215d0fd0df.nnue
  [ -f "$NET" ] || curl -fsSL -o "$NET" https://tests.stockfishchess.org/api/nn/nn-82215d0fd0df.nnue
  echo "82215d0fd0df3cde17fc47ac024c5b5736823ec390200abdd705c44660c69ee4  $NET" | sha256sum -c --quiet
  echo "Network is ready"
fi
