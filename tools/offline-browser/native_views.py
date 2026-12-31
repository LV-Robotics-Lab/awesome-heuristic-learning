"""Run the author's Playwright evaluator with independent observation hashes.

Usage: python -B native_views.py <checkout>/records/browser native.jsonl
Only the pinned offline synthetic workbench is opened. Keep the resulting
scratch log local. The public comparison needs only aggregates and hashes.
"""
import base64
import hashlib
import importlib.metadata
import io
import json
import os
from pathlib import Path
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(sys.argv[1]).resolve()
EVIDENCE = HERE / "evidence"
HOLDOUT = EVIDENCE / "holdout"
LOG = Path(sys.argv[2])
STAGES = {"baseline": "02/policy.py", "before_compaction": "03/policy.py", "frozen": "policy.py"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return digest(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode())


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check(path, sha):
    data = path.read_bytes()
    if digest(data) != sha:
        raise ValueError(path)
    return data.decode("utf-8")


# Pin the harness before importing any of its Python modules.
for name, key in {
    "cases.py": "3112f1e71730c2aebbfe4564aa7c28237cb11479da83a5add9fcd1367356aa86",
    "browser.py": "3ab677c09095cce87c8887f62d8ead3f9b002cc9595d85a017fa535cf60d769a",
    "policy_worker.py": "2ce87535b0aa2a8cf1af6dc846859d1bbe32767be0ac7e5bdd0aa911ab7fb4b2",
    "workbench.html": "dc78adde8b382b3ab8e23ec5d87ce43dbaee59017fb801a2fb229be05cb42e73",
    "evidence/02/policy.py": "cc2bf56698704de67e7635ce882b4cc0e1a31807c5992646c40bd93f4766eeef",
    "evidence/03/policy.py": "c6503d117991402d863b4cf6812b5c9665c4ca673f3a54656a43ef999f80a2ae",
    "evidence/policy.py": "952fd229df59f6d4f20dd7c43e8a6c892b6f6fe55fa17b002e99a3c66fd37ce3",
    "evidence/holdout/plan.json": "544ed214be919048ee77a1ac32933d8c9463cd16a3558702c01d52c2e17c0f20",
}.items():
    check(HERE / name, key)

sys.path.insert(0, str(HERE))
import browser

ORIGINAL_STEP = browser.interact
ORIGINAL_GRADE = browser.grade


def inspect_action(page, op, args):
    data = ORIGINAL_STEP(page, op, args)
    if op == "view":
        inspection["views"].append(canonical(data))
        if os.environ.get("HCU_DIAG"):
            inspection.setdefault("observed", []).append(data)
    if op == "canvas":
        with Image.open(io.BytesIO(base64.b64decode(data))) as png:
            rgb = png.convert("RGB")
            mask = bytes(pixel == color for pixel in rgb.getdata())
            inspection["board"] = {
                "size": rgb.size,
                "rgbSHA256": digest(rgb.tobytes()),
                "maskSHA256": digest(mask),
                "count": sum(mask),
            }
    return data


def inspect_grade(task, config, answer, events, downloads):
    inspection["files"] = list(map(digest, downloads))
    return ORIGINAL_GRADE(task, config, answer, events, downloads)


browser.interact = inspect_action
browser.grade = inspect_grade
plan = read(HOLDOUT / "plan.json")
assert len({s["seed"] for s in plan}) == len(plan) == 96
assert not set(x["seed"] for x in plan) & set(d["seed"] for d in read(EVIDENCE / "frozen.json")["dev"])

with sync_playwright() as p, LOG.open("x", encoding="utf8") as out:
    engine = p.chromium.launch(headless=True, args=[
        "--renderer-process-limit=1", "--num-raster-threads=1", "--disable-gpu",
        "--disable-background-networking", "--disable-extensions",
    ])
    versions = dict(chromium=engine.version, python=sys.version.split()[0],
                    pillow=importlib.metadata.version("Pillow"), playwright=importlib.metadata.version("playwright"))
    print(versions, flush=True)
    for stage, name in STAGES.items():
        score = read(HOLDOUT / stage / "score.json")
        assert engine.version == score["chromium"]
        policy = check(EVIDENCE / name, score["policy_sha256"])
        for index, spec in enumerate(plan):
            task, _ = browser.make_case(**spec)
            color = tuple(bytes.fromhex(task.get("color", "#")[1:]))
            inspection = {"views": [], "board": None, "files": []}
            result, visits = browser.trial(engine, policy, spec)
            assert task == result["task"]
            assert len(visits) == result["actions"]
            result.update(inspection, stage=stage, versions=versions, moves=[[r["op"], *r["args"]] for r in visits])
            print(json.dumps(result, ensure_ascii=False), file=out, flush=True)
            if (index + 1) % 16 == 0:
                print(stage, index + 1, flush=True)
    engine.close()
