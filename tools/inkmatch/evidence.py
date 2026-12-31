"""Check every archived decision against its release CSV and image keys."""
import csv
from pathlib import Path
import sys

import numpy as np
from prepare import exact, manifest, SPLITS


def verify(src, output):
    exact(src)
    paths, labels = manifest(src)
    rows = list(csv.DictReader(output.open(encoding="utf-8")))
    assert len(rows) == 20*sum(SPLITS.values())
    for name, count in SPLITS.items():
        folder = src/"evidence/pocket"
        published = list(csv.DictReader((folder/(name+".csv")).open()))
        actual = [r for r in rows if r["split"] == name]
        assert len(published) == len(actual) == 20*count
        with np.load(folder/(name+".npz"), allow_pickle=False) as data:
            np.testing.assert_array_equal(data["keys"], paths[name])
            # Original uses the benchmark's own reference order. The other
            # two sets use filenames from the alphabet/character directories.
            if name == "official":
                key = list(csv.DictReader((src/"evidence/official.csv").open()))
                expected = [int(k["true_index0"]) for k in key]
                assert [k["query"] for k in key] == [r["query"] for r in published]
            else:
                classes = [[p.rsplit("/",1)[0] for p in ep] for ep in paths[name]]
                expected = [ep[:20].index(letter) for ep in classes for letter in ep[20:]]
            assert expected == [n for _,truth,_ in labels[name] for n in truth]
            assert expected == [int(r["truth"])-1 for r in actual]
            for metric, archive in zip(["pocket","full","lite"],["pocket","ink","polynomial"]):
                chosen = data[archive].argmin(-1).reshape(-1).tolist()
                assert chosen == [int(v[archive]) for v in published]
                assert chosen == [int(v["archive_"+metric])-1 for v in actual]
            gap = np.diff(np.sort(data["pocket"])[...,:2],axis=-1).ravel()
            np.testing.assert_allclose(gap,[float(v["pocket_gap"]) for v in published],
                                       rtol=0,atol=1e-13)
            np.testing.assert_array_equal(gap,[float(v["archive_pocket_gap"]) for v in actual])
            np.testing.assert_array_equal(gap<2,[bool(int(v["review"])) for v in published])
        print(name,len(actual),"queries and",len(actual)*3,"choices checked")


if __name__ == "__main__":
    verify(Path(sys.argv[1]),Path(sys.argv[2]))
