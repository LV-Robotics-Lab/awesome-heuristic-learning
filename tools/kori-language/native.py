"""Reference predictions with the pinned unmodified detector and stopping policy."""
from pathlib import Path
import ast
import csv
import hashlib
import json
import re
import sys

base = Path(__file__).resolve().parents[2] / 'docs/lab/kori-language'
inputs = Path(sys.argv[1])
output = Path(sys.argv[2])


def verified(path, digest):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'Unexpected version of {path}')
    return raw.decode('utf-8')


detector = verified(inputs / 'langid_micro.py', 'a7a2d0450f46021f3e9a5497186c1a9388f630dcea3b60021af0bd66810a6ebe')
stop = verified(base / 'stop.py', 'a67ee4c8ff544d6f8cc25ecb0a41777351a4dd5b4c91fc5635754811208a57b4')
heldout = json.loads(verified(inputs / 'data/heldout_2368.json', '540cd8328e1455a303f8217377e45c8be2b619dded1f17e845ec04fbe3900288'))
papluca = verified(inputs / 'data/test.csv', 'cb7dfe272142815573b735b5d555d42d28d0d648187020f2d2eb3eebd772e759')
env = {}
exec(compile(detector, 'langid_micro.py', 'exec'), env)
exec(compile(stop, 'stop.py', 'exec'), env)
languages, patterns = [n.value for n in ast.walk(ast.parse(detector)) if isinstance(n, ast.Constant) and isinstance(n.value, str) and len(n.value) >= 40]
labels = re.findall('..', languages)
expressions = [re.compile('(?s)(?=' + p + ')') for p in patterns.split('/')]
assert len(labels) == len(expressions) == 20


def score(s):
    padded = f' {s.lower()} '
    return [(code, len(expr.findall(padded))) for code, expr in zip(labels, expressions)]


def reference(name, rows):
    trials = []
    for label, words in rows:
        def checked(prefix):
            ordered = score(prefix)
            assert max(ordered, key=lambda x: x[1])[0] == env['L'](prefix)
            return ordered
        winner, n = env['classify'](words, checked)
        trials.append([words, label, [winner, n, env['L'](words)]])
    counts = [len(trials), sum(a == y for _, y, (a, _, _) in trials),
              sum(n for _, _, (_, n, _) in trials), sum(b == y for _, y, (_, _, b) in trials)]
    print(name, counts, flush=True)
    return trials


panels = {'heldout': reference('heldout', heldout['kaggle_heldout'] + heldout['cjk_heldout']),
          'papluca': reference('papluca', [(k, msg) for k, msg in list(csv.reader(papluca.splitlines(keepends=True)))[1:] if k in labels])}
output.write_text(json.dumps(panels, ensure_ascii=False), encoding='utf-8')
