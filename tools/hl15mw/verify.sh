#!/bin/sh
# Rebuild the comparison tables outside the served docs. Run from the
# repository root after installing the pinned native and browser dependencies.
set -eu
if [ "$#" -ne 3 ]; then
  echo "Usage: $0 /path/to/embodied-hl-15 http://127.0.0.1:4313/ /path/to/empty/scratch" >&2
  exit 2
fi
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
project=$1
base=$2
scratch=$3
py=${PYTHON:-python3}
tools=tools/hl15mw
out=$scratch/reports
mkdir -p "$scratch" "$out/vertex" "$scratch/vertex" "$scratch/classic"
node "$tools/normals.mjs"
"$py" -B "$tools/native.py" "$project" "$scratch/base"
node "$tools/dynamics.mjs" "$scratch/base" "$scratch/dynamics.jsonl"
node "$tools/optics.mjs" "$scratch/base" "$out/optics.csv"
for mode in vertex classic; do
  export MW_DRAW=$mode
  dir=$scratch/$mode
  dest=$out
  if [ "$mode" = vertex ]; then dest=$out/vertex; fi
  node "$tools/check.mjs" "$base" "$scratch/base" "$dir/check.jsonl"
  node "$tools/suite.mjs" "$base" "$project" "$dir/suite.jsonl"
  node "$tools/paired.mjs" "$base" "$project" "$dir/paired.jsonl"
  "$py" -B "$tools/report.py" "$dir/check.jsonl" "$scratch/dynamics.jsonl" \
    --suite "$dir/suite.jsonl" --paired "$dir/paired.jsonl" --out "$dest"
done

"$py" -B "$tools/choose.py" --source "$out" --out "$out/selected.csv"
"$py" -B "$tools/native.py" "$project" "$scratch/selected" --select "$out/selected.csv"
node "$tools/dynamics.mjs" "$scratch/selected" "$scratch/selected/dynamics.jsonl"
node "$tools/optics.mjs" "$scratch/selected" "$out/selected-optics.csv"
for mode in vertex classic; do
  export MW_DRAW=$mode
  dest=$out
  if [ "$mode" = vertex ]; then dest=$out/vertex; fi
  # Each call writes private RGB and action arrays. Consume them before the
  # next call replaces them with data from the other configuration.
  MW_EVIDENCE=1 node "$tools/check.mjs" "$base" "$scratch/selected" "$scratch/$mode/selected.jsonl"
  "$py" -B "$tools/effects.py" "$project" "$scratch/selected" "$scratch/$mode/selected.jsonl" \
    "$scratch/selected/dynamics.jsonl" "$dest/effects.csv"
done
"$py" -B "$tools/compare.py" "$out"
node "$tools/ui.mjs" "$base" "" "$out"
echo "Tables written under $out"
