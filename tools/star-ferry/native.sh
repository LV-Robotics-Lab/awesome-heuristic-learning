#!/bin/sh
set -eu
# Two downloaded files in the supplied scratch directory. No network access needed.
here=$(CDPATH='' cd "$(dirname "$0")" && pwd)
cd "$1"
echo "5cc6a90d77fe39321f9f3a81f8f3d7c2c07edce625e94a7edeb6fdcf3581522b  study.zip
1d09b5b2df0a776fb9cb9bd4e4b1b3c297bf55fd8b2a0a0ba5277d84e2991bfa  routes.csv" | shasum -a 256 -c -
tmp=$(mktemp -d "$PWD/build.XXXXXXXX")
unzip -q study.zip -d "$tmp"
cd "$tmp/learning"
flags="--edition=2024 -C opt-level=3 -C codegen-units=1 -C overflow-checks=yes -C panic=abort"
rustc $flags --crate-type lib --crate-name star_pilots src/lib.rs -o "$tmp/libstar_pilots.rlib"
rustc $flags --extern "star_pilots=$tmp/libstar_pilots.rlib" "$here/oracle.rs" -o "$tmp/oracle"
"$tmp/oracle" > "$tmp/../oracle.bin"
