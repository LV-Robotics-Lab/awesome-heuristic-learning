"""Run both upstream Python programs on all 128 aligned masks."""
from prepare import LAB, input_root, weights
import csv
import json
from pathlib import Path
import sys
from time import perf_counter

import numpy as np

sys.path.insert(0, str(LAB))
import bridge


def diagnostics(model, mask, trace, version):
    """Independently compare the rendered diagnostic to each source utility."""
    if version == 9:
        for branch, mark in enumerate(m for m in trace.marks if m[1] == "current"):
            x, y = model.current(mask, branch)
            energy = np.zeros((64, 64))
            for v, axes in ((x, [(0,0),(0,1)]), (y, [(0,0),(1,0)])):
                for u, w in axes:
                    energy[u:u+v.shape[0],w:w+v.shape[1]] += np.abs(v) ** 2
            levels = np.array(bridge.normalized(np.sqrt(energy)))
            assert np.max(np.abs(levels - mark[3]["pixels"])) <= 1
    else:
        z, b, e, kernels = model.assemble(mask)
        system = z + np.tensordot(model.C, kernels, axes=1)
        v = model.solve(system,b)
        amplitudes, _ = model.edgevol(e, v)
        data = next(m[3] for m in trace.marks if m[1] == "voltage")
        displayed = np.array(data["real"]) + 1j * np.array(data["imag"])
        assert np.max(np.abs(displayed - amplitudes)) < 1e-7


def native(folder):
    base = input_root(folder)
    assert bridge.V_HASH == weights(base)
    info = json.loads(bridge.configure(base))
    assert info["decoded"] == "lzma"
    print("Versions", *info["versions"])
    out = []
    refs = {}
    with (base / "results/antenna/scores.csv").open() as f:
        for row in csv.DictReader(f):
            if row["model"] == "H10_5":  # separate five-step iteration study
                continue
            key = int(row["model"][1:]), row["split"], int(row["index"])
            assert key not in refs
            refs[key] = row
    assert len(refs) == 256
    rows = []
    start = perf_counter()
    delta = np.zeros(3)
    for i, (split, index, family) in enumerate(info["labels"]):
        for v in (9, 10):
            pred, metrics, _ = bridge.measure(i, v)
            traced, repeat, trace = bridge.measure(i, v, traced=True)
            assert all(np.array_equal(x,y) for x,y in zip(pred, traced))
            assert metrics == repeat and not trace.stack
            assert trace.marks[0][1] == "mask" and trace.marks[-1][1] == "result"
            if i in (0, 3, 20, 28, 57, 64, 67, 84, 92, 121):
                diagnostics(bridge.MODELS[v], bridge.DATA["m"][i], trace, v)
            if i in (0, 20):
                print(i, v, len(trace.events), len(trace.calls), *[x[1] for x in trace.marks])
            et, ep, power = pred
            out.append(np.stack([et.real, et.imag, ep.real, ep.imag, power]))
            ref = refs[v, split, index]
            assert ref["family"] == family
            ref_metrics = [float(ref[k]) for k in ["rmse", "complex_rel_l2", "phase_deg"]]
            delta = np.maximum(delta, np.abs(np.subtract(metrics, ref_metrics)))
            rows.append([v, split, index, family, *metrics, *ref_metrics])
        if i % 8 == 7:
            print(i + 1, f"{perf_counter() - start:.1f}s", "Δ", delta, flush=True)
    with (base / "native.json").open("w") as f:
        json.dump(dict(versions=info["versions"], rows=rows), f, allow_nan=False)
    np.save(base / "native.npy", np.stack(out))


if __name__ == "__main__":
    native(Path(sys.argv[1]))
