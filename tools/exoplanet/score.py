"""Evaluate the four original transit programs on all eligible held-out stars."""
import argparse
from pathlib import Path
import json
import hashlib
import numpy as np
import pyarrow.parquet as pq

TEST_SHA = '67842c1ae9dcdc0782c5fb5069d1d0e496193f591dc27c0c7f6a5e549be0ee08'
FILES = ['models/exo_champ.py', *[f'models_sub1k/exo_sub1k_{n}t.py' for n in [14, 26, 30]]]
COLUMNS = dict(G='flux_global', L='flux_local', O='flux_odd', E='flux_even')


def stars(path):
    with path.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == TEST_SHA
    table = pq.read_table(path, columns=['star_id', 'mission', 'disposition', 'has_transit_params',
                                         *COLUMNS.values()], use_threads=False)
    rows = [r for r in table.to_pylist() if r['has_transit_params'] and
            r['disposition'] in ('PLANET', 'FALSE_POSITIVE')]
    y = np.array([r['disposition'] == 'PLANET' for r in rows])
    obs = {k: np.frombuffer(b''.join(r[v] for r in rows), dtype='<f4').reshape(len(y), -1)
           for k, v in COLUMNS.items()}
    assert len(y) == 1534 and y.sum() == 945
    assert [x.shape[1] for x in obs.values()] == [201, 81, 201, 201]
    return rows, obs, y


def metrics(actual, pred, raw):
    tp, fp, fn, tn = (int(v.sum()) for v in
                      (actual & pred, ~actual & pred, actual & ~pred, ~actual & ~pred))
    # A tie between a planet and a false positive earns half a point.
    pos, neg = raw[actual, None], raw[~actual]
    auc = float(((pos > neg) + 0.5 * (pos == neg)).mean())
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, f1=2*tp/(2*tp+fp+fn),
                acc=(tp+tn)/len(actual), auc=auc)


def main(root, test, out):
    rows, obs, y = stars(test)
    truth = {m['file']: m for suffix in ('', '_sub1k') for m in
             json.loads((root / ('test_results'+suffix+'.json')).read_bytes())['models']}
    report = []
    for filename in FILES:
        ref = truth[filename]
        src = (root / filename).read_bytes()
        assert hashlib.sha256(src).hexdigest() == ref['sha256']
        program, raw_program = [compile(s, filename, 'exec') for s in (src, src.rsplit(b'>', 1)[0])]
        raw, pred = np.zeros(len(y)), np.zeros(len(y), dtype=bool)
        for i in range(len(y)):
            for c, dest in ((program, pred), (raw_program, raw)):
                scope = {k: v[i] for k, v in obs.items()}
                exec(c, scope)
                dest[i] = scope['p']
        if filename == FILES[0]:
            raw = np.nan_to_num(raw, nan=0.0, posinf=1e12, neginf=0.0)
        else:
            assert np.isfinite(raw).all()
        result = metrics(y, pred, raw)
        same = all(abs(reference - result[key]) < 1e-12 for key, reference in
                   ref['metrics'].items() if key in result)
        print(filename, same, result, flush=True)
        report.append(dict(file=filename, bytes=len(src), sha256=ref['sha256'], metrics=result,
                           matches=same, predictions=hashlib.sha256(pred.tobytes()).hexdigest()))
    out.write_text(json.dumps(dict(eligible=len(y), positives=int(y.sum()),
                                   test_sha256=TEST_SHA, numpy=np.__version__, models=report), indent=2)+'\n')


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('repo', type=Path)
    p.add_argument('test', type=Path)
    p.add_argument('out', type=Path)
    a = p.parse_args()
    main(a.repo, a.test, a.out)
