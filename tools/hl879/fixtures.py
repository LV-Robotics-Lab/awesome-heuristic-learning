"""Create an independent reference from the original (unmodified) Python runners."""
from pathlib import Path
import json
import sys
import tempfile

from native import POLICIES, checked, read


def cases(folder, tasks):
    pairs = read(folder / "paired.json")
    for policy in POLICIES:
        for suite in ("evaluate", "hlnoise", "paired"):
            if suite == "paired":
                version = next((x for x in pairs["policies"] if x["name"] == policy), None)
                if not version:
                    continue
                ref = dict(pairs, results=version["results"])
            else:
                ref = read(folder / (policy + "_" + suite + ".json"))
            for row in ref["results"]:
                n = ref["n"]
                errors = {int(k): v for k, v in row["errors"].items()}
                indices = {0, n // 2, n - 1} | set(errors)
                mode = row.get("mode", "noise")
                extra = row.get("extra_uniform_z_mm", 0)
                if suite == "paired":
                    indices, mode, extra = range(n), "paired", .4
                for i in sorted(indices):
                    cfg = dict(policy=policy, task=row["task"], layout=mode, extra=extra, trial=i)
                    yield cfg, ref["seed"], tasks.index(row["task"]), errors.get(i, "pass")


def export(folder, target):
    import warnings
    import numpy as np
    sys.path.insert(0, str(folder))
    from evaluate import trial, load, TASKS
    programs = {k: load(folder / (k + ".py")) for k in POLICIES}
    with target.open("w") as f:
        for cfg, seed, t, expected in cases(folder, TASKS):
            base = programs[cfg["policy"]]
            mode, i = cfg["layout"], cfg["trial"]
            if mode in ("noise", "paired"):
                rng = np.random.default_rng([seed, 3, t, i])

                # Identical to hlnoise.sample, retaining trial()'s full log.
                def callback(camera, move):
                    def sample():
                        p, z, r = camera()
                        return p, z + cfg["extra"] * rng.uniform(-1, 1, len(z)), r
                    base(sample, move)

                with warnings.catch_warnings():
                    warnings.simplefilter("error", RuntimeWarning)
                    result, log = trial(callback, seed, 2, t, i)
            else:
                m = ("normal", "shifted", "stress").index(mode)
                result, log = trial(base, seed, m, t, i)
            if result["status"] != expected:
                raise ValueError((cfg, expected, result["status"]))
            print(json.dumps(dict(cfg=cfg, seed=seed, log=log, **result), separators=(",", ":")), file=f)
    print(target, "reference ready")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        export(checked(Path(sys.argv[1]), tmp), Path(sys.argv[2]))
