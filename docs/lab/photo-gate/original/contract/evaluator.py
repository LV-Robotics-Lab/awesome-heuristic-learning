"""PROTECTED. Plays policies on cases, in parallel. Secrets are removed before any policy code runs."""
import hashlib
import importlib.util
import json
import os
import sys
import time
from multiprocessing import get_context
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
SPEC = json.loads((HERE / "suites.json").read_text())
SUITES = {s["name"]: {**SPEC["defaults"], **s} for s in SPEC["suites"]}
ORDER = [s["name"] for s in SPEC["suites"]]
SECRET_WORDS = ("SALT", "TOKEN", "KEY", "SECRET")


def seed_for(purpose, suite, number):
    """dev seeds are fixed and visible, gate seeds are new every round, release seeds need a secret."""
    return int(hashlib.sha256(f"{purpose}|{suite}|{number}".encode()).hexdigest()[:7], 16)


def load(folder):
    path = Path(folder) / "policy.py"
    name = "policy_" + hashlib.sha256(str(path).encode()).hexdigest()[:8]
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Policy()


def _play(job):
    folder, suite, seed, pool = job
    for name in list(os.environ):
        if any(word in name for word in SECRET_WORDS):
            os.environ.pop(name)
    import world
    begin = time.time()
    try:
        result = world.episode(load(folder), {**SUITES[suite], "seed": seed, "pool": pool})
        error = f"over the {world.BUDGET_S:.0f}s time budget" if result["slow"] else None
    except Exception as problem:                            # a crash scores zero, it is never dropped
        result, error = {"score": 0.0, "steps": 0}, f"{type(problem).__name__}: {problem}"
    return {"policy": str(folder), "suite": suite, "seed": seed, "score": result["score"], "steps": result["steps"],
            "seconds": round(time.time() - begin, 2), "error": error,
            **{key: result[key] for key in ("parts", "marks") if key in result}}


def run(jobs, workers=None, pool="gate"):
    """jobs: list of (policy folder, suite, seed). Returns one row per job, in the same order.

    `pool` is for worlds with a finite stock of cases. It names the part to draw from: practice, gate or secret.
    """
    with get_context("spawn").Pool(workers or os.cpu_count()) as processes:
        rows = processes.map(_play, [(*job, pool) for job in jobs], chunksize=max(1, len(jobs) // 64))
    if os.environ.get("EXPERIENCE_LOG"):                    # optional: how much practice did learning take?
        entry = {"time": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()), "script": Path(sys.argv[0]).name, "games": len(rows),
                 "steps": sum(r["steps"] for r in rows)}
        with open(os.environ["EXPERIENCE_LOG"], "a") as log:
            log.write(json.dumps(entry) + "\n")
    return rows
