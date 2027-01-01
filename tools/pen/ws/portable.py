"""Cross-check the optimized pose reuse against the untouched double-run driver."""
import argparse
import importlib
import json
from pathlib import Path
import sys

from native import SEEDS, publication


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("native", type=Path)
    p.add_argument("--seeds", type=int, nargs="+", choices=SEEDS, metavar="SEED",
                   default=[11937687497, 11937686784, 11937686786, 11937686802, 11937686877,
                            11937686791, 11937686887, 11937686828, 11937687807, 11937686905, 11937687496])
    args = p.parse_args()
    root = args.release.resolve()
    publication(root)
    measured = {r["seed"]: r for r in map(json.loads, args.native.read_text().splitlines())}
    sys.path.insert(0, str(root))
    driver = importlib.import_module("evaluate")
    assert driver.P == root
    rows = []
    for seed in args.seeds:
        out = driver.trial((seed, False, True))
        r = measured[seed]["ws"]
        assert out["passed"] == r["passed"] and out["effective_turns"] == r["turns"]
        assert out.get("genuine_proxy_pass") == r.get("audit", {}).get("passed")
        rows.append(out)
    print(json.dumps(dict(verified=len(rows), trial=rows), indent=2))


if __name__ == "__main__":
    main()
