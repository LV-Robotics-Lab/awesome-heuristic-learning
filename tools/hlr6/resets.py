"""Audit reset coordinates and goals independently of controller outcomes."""
from argparse import ArgumentParser
import json
from pathlib import Path
from unittest.mock import patch

from native import environment
from source import cases, sha


def setup(ev, row):
    def capture(args):
        model, state, policy = ev.judge.start(*args)
        q = state.qpos
        assert not state.time and model.nu == 14 and len(q) >= 23
        return {"q": q.tolist(), "goals": policy.g, "initial": sha(q.tobytes())}
    task, seed = row["task"], row["seed"]
    if row["extra"]:
        with patch.object(ev.judge, "trial", capture):
            return ev.shifted.run((task, seed, 5.0))
    return capture((task, seed, "JEPA"))


def generate(root, path):
    rows = cases(root)
    ev = environment(root)
    with path.open("w") as out:
        for i, (key, row) in enumerate(rows.items()):
            out.write(json.dumps(dict(case=key, **setup(ev, row)), separators=(",", ":")) + "\n")
            if i % 500 == 499:
                print("Resets", i+1, flush=True)


def compare(path, browser, output):
    raw = {x["case"]: x for x in map(json.loads, path.open())}
    assert len(raw) == 7000
    num = exact = goals = 0
    largest = worst = 0.0
    def flatten(rows):
        return [v for row in rows for v in row]
    def error(a, b):
        return max(abs(x-y) for x, y in zip(a, b, strict=True))
    for record in map(json.loads, browser.open()):
        key = record["case"]
        reference = raw.pop(key)
        assert record["sight"] == "live"
        assert record["extra"] == bool(int(key.split("-")[1]) % 2)
        exact += reference["initial"] == record["initial"]
        largest = max(largest, error(reference["q"], record["q"]))
        goals += reference["goals"] == record["goals"]
        worst = max(worst, error(flatten(reference["goals"]), flatten(record["goals"])))
        num += 1
    assert not raw and num == 7000
    result = dict(compared=num, exact_qpos=exact, max_abs_qpos=largest,
                  exact_goals=goals, max_abs_goals=worst)
    print(result)
    if output:
        output.write_text(json.dumps(result, indent=2)+"\n")
    assert largest < 1e-10 and worst < 1e-10


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("resets", type=Path)
    p.add_argument("--browser", type=Path, help="Compare an existing reset log to a browser run")
    p.add_argument("--save", type=Path)
    a = p.parse_args()
    if a.browser:
        compare(a.resets, a.browser, a.save)
    else:
        generate(a.checkout.resolve(), a.resets)
