"""Verify pinned files and rerun the native comparisons and trace checks."""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / "docs" / "lab" / "penlogic"
PINS = json.loads((SITE / "pins.json").read_bytes())
TEST_DIGEST = "74d168d19a1a1c66c619f3f873fb9bdf7beb30edf897b4dcde458f19ea53ffd5"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def expect(data, expected, name):
    if digest(data) != expected:
        raise ValueError("Unexpected digest for " + name)
    return data


def get(path, root, meta, prefix, expected):
    if root:
        return expect((root / path).read_bytes(), expected, path)
    url = "https://raw.githubusercontent.com/{}/{}/{}{}".format(
        meta["repo"], meta["sha"], prefix, path
    )
    with urllib.request.urlopen(url, timeout=25) as response:
        return expect(response.read(2_000_000), expected, path)


def install(args, temp):
    task_dir = temp / "tasks"
    task_dir.mkdir()
    for scope, local, prefix, dest in [
        ("program", args.source, "", temp),
        ("benchmark", args.bbh, "bbh/", task_dir),
    ]:
        meta = PINS[scope]
        for name, sha in meta["files"].items():
            (dest / name).write_bytes(get(name, local, meta, prefix, sha))
    path = "test_solver.py"
    (temp / path).write_bytes(get(path, args.source, PINS["program"], "", TEST_DIGEST))
    for name, sha in PINS["adapters"].items():
        (temp / name).write_bytes(expect((SITE / name).read_bytes(), sha, name))
    return task_dir


def check_traces(observe):
    records = []
    for key in observe.INPUTS:
        variants = ["frozen"]
        if key.startswith("swap/"):
            variants.append("transfer")
        if key.startswith("words/"):
            variants.append("manual")
        for mode in variants:
            fn, params = observe.selected(key, mode)
            answer = fn(*params)
            stops = []
            tracer = observe.Observer(fn, lambda raw: stops.append(json.loads(raw)))
            try:
                sys.settrace(tracer)
                traced_answer = fn(*params)
            finally:
                sys.settrace(None)
            stops.append(json.loads(tracer.stop))
            if answer != traced_answer or answer != stops[-1]["result"]:
                raise ValueError("Return mismatch " + key)
            for i, event in enumerate(stops, 1):
                prefix = json.loads(observe.trace_one(key, mode, i))
                if prefix != event or event["last"] != (i == len(stops)):
                    raise ValueError(f"Trace mismatch {key} {mode} {i}")
            data = json.dumps(stops, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            records.append({"key": key, "mode": mode, "count": len(stops), "sha256": digest(data.encode())})
    return records


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--source", type=Path, help="local PenLogic checkout")
    ap.add_argument("--bbh", type=Path, help="local BIG-Bench-Hard/bbh directory")
    ap.add_argument("--fetch", action="store_true", help="read missing checkouts from pinned upstream URLs")
    ap.add_argument("--write-traces", type=Path, help="save native event digests in a new file")
    args = ap.parse_args()
    if not args.fetch and not (args.source and args.bbh):
        ap.error("pass --source and --bbh, or --fetch")
    with tempfile.TemporaryDirectory(prefix="penlogic-") as d:
        folder = Path(d)
        task_dir = install(args, folder)
        # Only verified files enter the isolated import directory.
        subprocess.run([sys.executable, "-B", "-s", "-E", "-m", "unittest", "test_solver"],
                       cwd=folder, check=True)
        sys.path.insert(0, str(folder))
        import score
        import observe
        result = json.loads(score.compare(task_dir))
        summary = json.loads((HERE / "results.json").read_bytes())
        if result != summary["results"]:
            raise ValueError("The full comparison differs")
        trace = check_traces(observe)
        if args.write_traces:
            with args.write_traces.open("x", encoding="utf8") as dest:
                json.dump(trace, dest, indent=2)
                dest.write("\n")
        elif trace != json.loads((HERE / "traces.json").read_bytes()):
            raise ValueError("The live traces differ")
        print("Native", sys.version.split()[0], result["correct"], "/", result["total"])
        print("Swaps", result["transfer"])
        print("Example configurations", len(trace), "events", sum(r["count"] for r in trace))


if __name__ == "__main__":
    main()
