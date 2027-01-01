"""Check the released trial sets using the exact policy, scene and scoring scripts."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile

SHA = "1342d970a653f5fef3ff2bdb207e8fb234de7426f3811b49744c3834258d2276"
POLICIES = ("hl879", "hl899x", "hl885", "hl899r", "n5")


def checked(archive, local):
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA:
        raise ValueError("Expected HL879.zip from d742a987f79183792566332c5af82c930cd83063")
    with ZipFile(archive) as pack:
        pack.extractall(local)
    return Path(local) / "HL879"


def read(path):
    return json.loads(path.read_bytes())


def job(folder, file, *args):
    env = dict(os.environ, OPENBLAS_NUM_THREADS="1", VECLIB_MAXIMUM_THREADS="1", MKL_NUM_THREADS="1",
               OMP_NUM_THREADS="1", NUMEXPR_NUM_THREADS="1", BLIS_NUM_THREADS="1")
    subprocess.run([sys.executable, "-B", "-u", file + ".py", *args], cwd=folder,
                   env=env, check=True)


def pairs(path, folder, resume):
    fixture = read(folder / "paired.json")
    for original in fixture["policies"]:
        name = original["name"]
        dest = path / (name + "_paired.json")
        if not (resume and dest.is_file()):
            job(folder, "paired", name, dest)
        actual = read(dest)
        print("paired", name, "same", actual == original, flush=True)
        if actual != original:
            raise ValueError(name + " paired report mismatch")


def compare(path, folder, policies, resume):
    records = []
    for name in policies:
        for script in ("evaluate", "hlnoise"):
            file = name + "_" + script + ".json"
            base = read(folder / file)
            dest = path / file
            if not (resume and dest.is_file()):
                job(folder, script, "--policy", name + ".py", "--seed", str(base["seed"]),
                    "--n", str(base["n"]), "--jobs", "1", "--out", dest)
            fresh = read(dest)
            checks = ["policy", "seed", "n", "policy_bytes", "total",
                      "sha256" if script == "evaluate" else "hashes"]
            for key in checks:
                if fresh[key] != base[key]:
                    raise ValueError((file, key))
            for x, y in zip(base["results"], fresh["results"], strict=True):
                for key in ("task", "mode", "extra_uniform_z_mm", "n"):
                    if x.get(key) != y.get(key):
                        raise ValueError((file, key))
                records.append([name, base["seed"], x["task"], x.get("mode", "stress"),
                                x.get("extra_uniform_z_mm", ""), x["n"], x["passed"], y["passed"],
                                int(x["errors"] == y["errors"]),
                                int(x["metrics"] == y["metrics"]) if "metrics" in x else "",
                                int(x["trace_sha256"] == y["trace_sha256"]),
                                x["trace_sha256"], y["trace_sha256"]])
            with (path / "cells.csv").open("w", newline="") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow("policy seed task mode extra_mm n published native errors_match metrics_match "
                           "trace_match published_trace native_trace".split())
                w.writerows(records)
            print("CHECKED", name, script, base["passed"], fresh["passed"],
                  sum(r[8] for r in records), "failure sets and", sum(r[10] for r in records),
                  "digests matched out of", len(records), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--resume", action="store_true")
    p.add_argument("--policies", choices=POLICIES, nargs="+", default=POLICIES)
    p.add_argument("--skip-paired", action="store_true")
    args = p.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        root = checked(args.archive, tmp)
        compare(args.output.resolve(), root, args.policies, args.resume)
        if not args.skip_paired:
            pairs(args.output.resolve(), root, args.resume)
