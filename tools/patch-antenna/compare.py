"""Produce the release table. Report discrepancies, including threshold crossings."""
from pathlib import Path
import csv
import json
import sys

import numpy as np


def compare(base, destination):
    native = json.loads((base / "native.json").read_text())
    web = json.loads((base / "browser.json").read_text())
    print("Native", *native["versions"])
    print("Chrome", web["version"], *web["versions"], web["decoded"])
    fields = np.load(base / "native.npy", allow_pickle=False)
    assert fields.shape == (256, 5, 19, 24)
    other = np.asarray(web["outputs"]).reshape(fields.shape)
    assert np.isfinite(other).all() and np.isfinite(fields).all()
    gap = abs(fields - other)
    print("Maximum |native - browser| by channel", np.max(gap, axis=(0,2,3)))
    assert len(native["rows"]) == len(web["rows"]) == len(web["traces"]) == 256
    records, measures = [], []
    for i, (a, b, t) in enumerate(zip(native["rows"], web["rows"], web["traces"])):
        assert a[:4] == b[:4] and a[0] == 9 + i%2
        assert i // 2 == a[2]+64*(a[1] == "fresh")
        scores = [a[4:7], b[4:], a[7:]]
        measures.append(scores)
        records.append([a[0], a[1], a[2]] +
                       [format(x, ".15g") for row in scores[:2] for x in row] +
                       [format(np.max(gap[i,:4]), ".4g"), format(np.max(gap[i,4]), ".4g"), *t])
    values = np.asarray(measures).reshape(128,2,3,3)
    assert np.isfinite(values).all()
    print("Max native vs browser", abs(values[:,:,0]-values[:,:,1]).max(axis=(0,1)))
    print("Max browser vs author", abs(values[:,:,1]-values[:,:,2]).max(axis=(0,1)))
    passes = values[...,0] < .1
    print("Verdict discrepancies", np.argwhere(np.any(passes != passes[...,:1], axis=2)))
    print("Trace ranges (call entries, events, checkpoints)")
    for k in [0,1]:
        t = np.array(web["traces"][k::2])
        print(k+9, t.min(axis=0), t.max(axis=0))
    for sl in [slice(0,64), slice(64,128), slice(None)]:
        a = values[sl]
        for idx in [0,1]:
            print(sl, "H"+str(idx+9), np.mean(a[:,idx,1], axis=0),
                  int((a[:,idx,1,0] < .1).sum()), "/", len(a))
        print("H10 lower power RMSE", int((a[:,1,1,0] < a[:,0,1,0]).sum()))
    if len(sys.argv) > 3:
        Path(sys.argv[3]).write_text(json.dumps(values[:,:,1,0].tolist(), separators=(",",":")) + "\n")
    with destination.open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["model","split","index"]+
                        [run+"_"+s for run in ("native","browser") for s in ("rmse","rel","phase_deg")] +
                        ["max_component_gap","max_power_gap","call_entries","events","checkpoints"])
        writer.writerows(records)


if __name__ == "__main__":
    compare(Path(sys.argv[1]), Path(sys.argv[2]))
