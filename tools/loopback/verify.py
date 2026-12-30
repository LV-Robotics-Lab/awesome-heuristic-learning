"""Check exact operation order and results against stock CPython line events.

Tested on CPython 3.12 and 3.14. The reference reads the original (uninstrumented)
frames at the next source line or return. It never evaluates an expression
a second time. This test is independent of the browser and of its renderer.
"""

import argparse
import ast
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys

from native import CONDITIONS, TASKS, WEB, get_complex_task, get_task, record
from prepare import COMMIT, HERE, MODULES, digest

KINDS = (ast.Assign, ast.AugAssign, ast.If, ast.Return)


def integrity():
    upstream = json.loads((HERE / "upstream.json").read_text())
    manifest = json.loads((WEB / "release.js").read_text().split("export const release=")[1].rstrip(";\n"))
    assert manifest["commit"] == COMMIT and len(manifest["files"]) == 21
    for rel in ("LICENSE", "NOTICE", *(f"loopback_hl/{m}.py" for m in MODULES)):
        assert digest(WEB / rel) == upstream[rel], rel
    for rel, expected in manifest["files"].items():
        assert digest(WEB / rel) == expected, rel


def plain(obj):
    return json.loads(json.dumps(obj, allow_nan=False))


@lru_cache(maxsize=16)
def reference(task, mode):
    name = TASKS[task]
    spec = get_complex_task(name) if task == "lander" else get_task(name)
    src = WEB / "programs" / f"{task}_{mode}.py"
    return spec, runpy.run_path(str(src))["predict_raw"]


@lru_cache(maxsize=18)
def spans(filename):
    lines = Path(filename).read_text().splitlines()
    code = ast.parse("\n".join(lines))
    return lines, {node.lineno: node for node in ast.walk(code) if isinstance(node, KINDS)}


def instructions(rows):
    # Only the chosen source ranges are shared with the adapter. Derive
    # assignment targets and branch destinations from the files on disk.
    points, nodes = {}, []
    for index, row in enumerate(rows):
        rel = "loopback_hl" if row["fn"].startswith("_eval_") else "programs"
        source = str(WEB / rel / row["file"])
        lines, statements = spans(source)
        start, end = row["line"], row["end"]
        statement = statements[start]
        if isinstance(statement, ast.If):
            assert end == statement.body[0].lineno - 1
        else:
            assert statement.end_lineno == end
        assert row["code"] == " ".join(s.strip() for s in lines[start - 1:end])
        nodes.append(statement)
        table = points.setdefault((source, row["fn"]), {})
        for line in range(start, end + 1):
            assert line not in table
            table[line] = index
    return points, nodes


def read(node, frame, event, result):
    if isinstance(node, ast.Return):
        assert event == "return"
        return result
    if isinstance(node, ast.If):
        # A branch is true when its next line enters the original body.
        return frame.f_lineno == node.body[0].lineno
    values = frame.f_locals
    target = node.targets[0] if isinstance(node, ast.Assign) else node.target
    if isinstance(target, ast.Tuple):
        return [values[n.id] for n in target.elts]
    return values[target.id]


def direct_run(task, mode, condition, seed, mapping, helper_names):
    spec, policy = reference(task, mode)
    points, nodes = mapping
    events, calls = [], []
    evaluator = spec._episode_evaluator.__code__
    program = policy.__code__.co_filename

    def profile(frame, kind, arg):
        if kind == "call":
            fn = frame.f_code.co_name
            frame = frame.f_back
        elif kind == "c_call":
            fn = arg.__name__
        else:
            return
        if fn not in helper_names or frame is None:
            return
        path = [fn]
        if frame.f_code.co_name == "select_action":
            path.append("select_action")
            frame = frame.f_back
        while frame and frame.f_code.co_filename == program:
            if frame.f_code.co_name != "<listcomp>":
                path.append(frame.f_code.co_name)
            frame = frame.f_back
        # The initial reset runs before the first Step and has no call panel.
        if frame and frame.f_code is evaluator and "step_idx" in frame.f_locals:
            path.append(evaluator.co_name)
            calls.append(" › ".join(reversed(path)))

    def select(frame, event, arg):
        if event != "call":
            return
        key = (frame.f_code.co_filename, frame.f_code.co_name)
        if key not in points:
            return
        table = points[key]
        current = None
        owner = []
        cursor = frame
        while cursor:
            code = cursor.f_code
            if (code.co_filename, code.co_name) in points:
                owner.append(code.co_name)
            cursor = cursor.f_back
        path = " › ".join(reversed(owner))

        def watch(active, kind, result):
            nonlocal current
            assert kind in {"line", "return"}
            following = table.get(active.f_lineno) if kind == "line" else None
            if current is not None and following != current:
                value = read(nodes[current], active, kind, result)
                events.append((current, path, value))
            current = following
            return watch

        return watch

    sys.settrace(select)
    sys.setprofile(profile)
    try:
        score = spec.evaluate_episode_batch(policy, (seed,), **CONDITIONS[condition])
    finally:
        sys.setprofile(None)
        sys.settrace(None)
    return score, plain(events), calls


def verify():
    integrity()
    runs = plain(record()["runs"])
    refs = {(r["task"], r["mode"], r["condition"], r["seed"]): r for r in runs}
    from bridge import HELPERS, Session

    session = Session()
    mappings, paths = {}, {}
    total = steps = helpers = 0
    for case, run in refs.items():
        task, mode, condition, seed = case
        meta = json.loads(session.reset(*case))
        peer = refs[task, meta["against"], condition, seed]
        if (task, mode) not in mappings:
            mappings[task, mode] = instructions(meta["rows"])
        score, operations, calls = direct_run(*case, mappings[task, mode], HELPERS)
        seen = []
        assert score == run["score"], case
        # Keep numeric tolerances separate from exact control-flow identity.
        rows = meta["rows"]
        trace = [[rows[i]["file"], rows[i]["line"], owner, value if type(value) is bool else None]
                 for i, owner, value in operations]
        payload = json.dumps([trace, calls], ensure_ascii=False, separators=(",", ":")).encode()
        paths["/".join(map(str, case))] = sha256(payload).hexdigest()
        step = 0
        for index, expected in enumerate(operations):
            event = json.loads(session.resume())
            seen.extend(event["calls"])
            actual = [event["line"], event["owner"], event["value"]]
            assert actual == expected, (case, step, index, actual, expected)
            assert event["done"] == (index + 1 == len(operations)), case
            if event["key"] in ("step_rewards", "reward_sum", "ep_sum"):
                for field, value in run["frames"][step].items():
                    assert event["state"][field] == value, (case, step, field)
                    if field not in ("raw", "reused"):
                        assert event["other"][field] == peer["frames"][step][field], (case, step, field)
                step += 1
            total += 1
        assert seen == calls, (case, seen[:20], calls[:20])
        helpers += len(seen)
        assert step == len(run["frames"]), case
        assert event["state"]["score"] == score and event["other"]["score"] == peer["score"]
        steps += step
    session.close()
    print(len(runs), "episodes,", steps, "steps,", total, "exact statement values and owners,")
    print(helpers, "matching helper paths in execution order")
    return paths


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--paths", type=Path, help="native control-flow digests for compare.mjs")
    args = parser.parse_args()
    result = verify()
    if args.paths:
        args.paths.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
