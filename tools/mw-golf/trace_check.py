"""Check the live generator's expression order, spans and values against CPython."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from native import PINS, read, np

LAB = HERE.parents[1] / "docs/lab/mw-golf"


class Frame:
    """The worker supplies a JS Float64Array with this conversion method."""
    def __init__(self, obs):
        self.obs = obs

    def to_py(self):
        return self.obs.copy()


def test(source, task, seed, output, runtime):
    spans = json.loads(runtime["prepare"](source, task, True))
    expressions = {k: source[lo:hi] for k, (line, lo, hi) in spans.items()}
    assert all(expressions.values()) and expressions["action"] == source.partition("lambda o:")[2]
    order = list(spans)[1:] + ["action"]
    # Independently evaluate each highlighted expression from its original
    # byte range. Source bytes were checked before reaching this function.
    fragments = {k: compile("(" + v + ")", task + ".py", "eval") for k, v in expressions.items()}
    records = output / task
    result = json.loads((records / f"{seed}.json").read_text())
    data = gzip.decompress((records / f"{seed}.gz").read_bytes())
    assert sha256(data).hexdigest() == result["sha"]
    rows = np.frombuffer(data, dtype="<f8")[:-39].reshape(result["result"]["steps"], -1)
    choices = set()
    for row in rows:
        obs = row[:39]
        runtime["begin"](Frame(obs))
        visited = {}
        while True:
            key, values = json.loads(runtime["advance"]())
            assert key not in visited
            visited[key] = values
            if key == "action":
                break
        assert list(visited) == order
        assert np.array_equal(visited["action"], row[39:43])
        expected = {"o": obs.copy(), "__builtins__": {}}
        for key, actual in visited.items():
            value = eval(fragments[key], expected)
            assert np.array_equal(np.asarray(value).ravel(), actual), (task, key, value, actual)
        assert np.array_equal(obs, expected["o"])
        if "carry" in visited:
            cut = .44 if task == "mw-peg-insert-side" else .5
            use_target = bool(obs[3] < cut)
            assert visited["carry"] == [use_target] and expressions["carry"].startswith("o[3]<")
            choices.add(use_target)
            if task == "mw-peg-insert-side":
                # Both tuple elements are evaluated, even when the first wins.
                assert order[:4] == ["approach", "insert", "carry", "diff"]
                assert visited["diff"] == visited["insert" if use_target else "approach"]
            else:
                offset = 36 if use_target else 4
                assert visited["offset"] == [offset]
                n = 2 if task == "mw-push" else 3
                assert visited["aim"] == obs[offset:offset+n].tolist()
    print(task, len(rows), "actions,", len(order), "expressions,", sorted(choices))
    return len(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("records", type=Path)
    parser.add_argument("--pins", type=Path, default=PINS)
    parser.add_argument("--seed", type=int, default=300000)
    args = parser.parse_args()
    files, _, _ = read(args.checkout, args.pins)
    scope = {}
    script = LAB / "trace.py"
    exec(compile(script.read_bytes(), str(script), "exec"), scope)
    total = 0
    for task, original in files.items():
        assert original == (LAB / f"{task}.py.txt").read_bytes()
        total += test(original.decode(), task, args.seed, args.records, scope)
    print(total, "unchanged actions")


if __name__ == "__main__":
    main()
