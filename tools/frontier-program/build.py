"""Materialize and verify the v13 frontier-program twin drafts from a pinned release."""

import argparse
import ast
import hashlib
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / "docs/lab/frontier-program"
TASK = "frontier-program"
ROOT = f"tasks/{TASK}/"
ARMS = ("blind", "feedback")


def sha(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode("utf-8")).hexdigest()


def extract_functions(text, names, context, filename):
    """Load only attested prompt tooling. Model text goes through the upstream parser."""
    tree = ast.parse(text)
    tree.body = [
        item for item in tree.body
        if (isinstance(item, ast.Assign) and filename == "revision_agent.py")
        or (isinstance(item, ast.FunctionDef) and item.name in names)
    ]
    exec(compile(tree, filename, "exec"), context)


def make(directory, output):
    pins = json.loads((HERE / "inputs.json").read_text())
    files = {}
    for name, wanted in pins["files"].items():
        files[name] = data = (directory / name).read_bytes()
        if sha(data) != wanted:
            raise ValueError("Check pinned revision for " + name)

    context = dict(ast=ast, json=json, hashlib=hashlib, re=re)
    extract_functions(files["tools/mlx_agent.py"], ["extract_python_source"], context, "mlx_agent.py")
    extract_functions(files["tools/revision_agent.py"], {
        "identify", "digest", "starter", "assemble", "messages", "prompt_digest"
    }, context, "revision_agent.py")
    task = files[ROOT + "instruction.md"].decode()
    starter = context["starter"](task)
    generation = json.loads(files["results/v13/generation.json"])
    pairs = json.loads(files["results/v13/analysis.json"])["pairs"]
    replay = json.loads(files["results/v13/replay.json"])
    assert replay["starters"][TASK] == sha(starter)
    assert len(pairs) == 24 and all(all(p["matches"].values()) for p in pairs)
    def changed(key):
        return [p["index"] for p in pairs if key(p["blind"]) != key(p["feedback"])]
    counts = dict(
        pairs=len(pairs),
        raw=changed(lambda a: a["turns"][1]["raw_sha256"]),
        assembled=changed(lambda a: a["turns"][1]["sha256"]),
        submitted=changed(lambda a: a["submitted"]),
        held=changed(lambda a: a["scores"]["selected"]),
    )
    assert len(counts["raw"]) == 22 and counts["submitted"] == [1, 2, 3, 14, 19, 20]
    assert counts["held"] == [19]
    trials = {g["receipt"]["trial_id"]: g for g in generation["records"]}
    programs = {sha(starter): starter}
    subset = []
    for pair in pairs:
        if pair["task"] != TASK:
            continue
        row = {k: pair[k] for k in ("index", "model", "seed")}
        for arm in ARMS:
            run = pair[arm]
            record = trials[run["id"]]
            assert record["cell"]["arm"] == "mlx-edit-" + arm
            assert record["cell"]["task"] == TASK
            first = None
            best, score = None, -1
            for turn, raw in zip(run["turns"], record["responses"], strict=True):
                prompt = context["messages"](task, record["cell"]["arm"], first)
                assert context["prompt_digest"](prompt) == turn["prompt_sha256"]
                assert sha(raw) == turn["raw_sha256"]
                text, error = context["assemble"](task, raw)
                key = turn["sha256"]
                assert not error and sha(text) == key and text == record["sources"][key]
                programs[key] = text
                result = replay["scores"][TASK][key]
                assert result["public"] == turn["public"]
                assert result["held"] == turn["held"]
                first = raw, turn["public"]
                if result["public"].get("reward", -1) > score:
                    score = result["public"]["reward"]
                    best = turn["turn"]
            assert run["selected_turn"] == best
            assert run["submitted"] == run["turns"][(best or 2) - 1]["sha256"]
            assert run["submitted"] == record["trial"]["artifact_sha256"]
            row[arm] = {
                "trial": run["id"], "modelRevision": record["trial"]["revision"],
                "first": run["turns"][0]["sha256"], "second": run["turns"][1]["sha256"],
                "seed": run["turns"][1]["seed"], "selected": best, "submitted": run["submitted"],
                "message": prompt[-1]["content"], "digest": run["turns"][1]["prompt_sha256"],
            }
        assert row["blind"]["first"] == row["feedback"]["first"]
        subset.append(row)
    assert len(subset) == 8 and len(programs) == 24
    assert set(programs) == set(replay["scores"][TASK])
    assert replay["cases"][TASK][0] == json.loads(files[ROOT + "tests/cases.json"])
    cases = [[(name, seed) for name in ("rooms", "halls", "pillars") for seed in range(4)]]
    cases += replay["cases"][TASK]
    assert list(map(len, cases)) == [12, 60, 60, 60, 60, 60, 60]
    assert len({tuple(c) for panel in cases for c in panel}) == 372
    reference = {}
    for key in sorted(programs):
        entry = replay["scores"][TASK][key]
        reference[key] = {
            "public": entry["public"], "held": entry["held"],
            "episodes": [x["reward"] for x in entry["episodes"]],
            "panels": [p["reward"] for p in entry["panels"]],
        }
    # Deliberately keep metrics and validation prompts outside the worker input.
    bundle = dict(programs=programs, cases=cases)
    study = dict(
        revision=pins["revision"], starter=sha(starter), pairs=subset, summary=counts,
        reference=reference,
    )
    output.mkdir(parents=True, exist_ok=True)
    stamps = {}
    def save(name, data):
        (output / name).write_bytes(data)
        stamps[name] = sha(data)
    for name in ("arena.py", "program.py"):
        save(name, files[ROOT + "environment/" + name])
    save("LICENSE.txt", files["LICENSE"])
    for name, data in [("study.json", study), ("programs.json", bundle)]:
        save(name, (json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode())
    stamps["observe.py"] = sha((DEST / "observe.py").read_bytes())
    manifest = "export const hashes=" + json.dumps(stamps, indent=2) + ";\n"
    (output / "hashes.js").write_text(manifest)
    print(json.dumps(counts), len(subset), "pairs,", len(programs), "unique sources")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("--output", type=Path, default=DEST)
    args = p.parse_args()
    make(args.release, args.output)
