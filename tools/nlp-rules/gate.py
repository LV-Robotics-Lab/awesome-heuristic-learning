"""Run only the six reviewed public scoring functions from the pinned gate."""
import ast
from collections import Counter, defaultdict
import hashlib
import json
import re
import sys
import unicodedata

digest = "a30976ba9c7229ea15314ed55c8878ef8da6e39fd38816873f5ec63ad6aa8ab5"


def score(payload):
    source = payload["gate"]
    if hashlib.sha256(source.encode()).hexdigest() != digest:
        raise ValueError("Unexpected gate source")
    names = {"norm", "match", "contrasts", "numeric", "substitutions", "consistency"}
    tree = ast.parse(source)
    tree.body = [
        item for item in tree.body
        if isinstance(item, ast.FunctionDef) and item.name in names
    ]
    if len(tree.body) != len(names):
        raise ValueError("Unexpected public test API")
    scope = dict(re=re, unicodedata=unicodedata, Counter=Counter, defaultdict=defaultdict)
    exec(compile(tree, "bench/gate.py", "exec"), scope)
    pairs = payload["pairs"]
    sentences = [s for _, pair in pairs for s, _ in pair]
    probes = list(scope["substitutions"](sentences, 0))
    if "versions" not in payload:
        return probes
    out = {}
    baseline = payload["versions"]["baseline"]
    for key, version in payload["versions"].items():
        totals, _ = scope["contrasts"](pairs, baseline, version, [])
        checks = scope["consistency"](probes, baseline, version, [])
        hit = sum(scope["match"](s, expr, version[s][0]) for _, pair in pairs for s, expr in pair)
        out[key] = {"pairs": totals["after"], "sentences": hit, **checks}
    return out


if __name__ == "__main__":
    print(json.dumps(score(json.load(sys.stdin)), ensure_ascii=False))
