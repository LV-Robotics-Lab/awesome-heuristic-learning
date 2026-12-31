"""Run the released comparison, then break it down without exporting prompts."""
import contextlib
import io
import hashlib
import json
import runpy
import sys
from pathlib import Path

import replay
import solve
import transfer


def compare(path):
    root = Path(path)
    stream = io.StringIO()
    with contextlib.redirect_stdout(stream):
        # This verifies SHA-256 of every selected prompt and target, and
        # rejects any comparison rows missing from the pinned release.
        replay.replay(root)
    stats = json.loads(stream.getvalue())
    base = Path(solve.__file__).parent
    paired = json.loads((base / "baseline.json").read_text())
    counts = {}
    sequences = {k: hashlib.sha256() for k in ("frozen", "manual")}
    for task, ordinal, text, expected in replay.inputs(root):
        row = counts.setdefault(task, [0, 0, 0, 0])
        answer = replay.predict(text)
        manual = replay.predict(text, solve.MANUAL)
        for name, value in (("frozen", answer), ("manual", manual)):
            line = json.dumps([task, ordinal, value], separators=(",", ":")) + "\n"
            sequences[name].update(line.encode())
        truth = replay.normalized(expected)
        row[0] += int(replay.normalized(answer) == truth)
        row[1] += int(replay.normalized(manual) == truth)
        row[2] += int(paired[f"{task}/{ordinal}"]["ok"])
        row[3] += int(not answer)
    if list(map(sum, zip(*counts.values()))) != [
        stats[k] for k in ("correct", "manual", "model", "abstained")
    ]:
        raise ValueError("Incomplete table")
    stats["files"] = counts
    stats["output_sha256"] = {k: h.hexdigest() for k, h in sequences.items()}
    saved = sys.argv
    stream = io.StringIO()
    try:
        sys.argv = [transfer.__file__, str(root)]
        with contextlib.redirect_stdout(stream):
            runpy.run_path(transfer.__file__, run_name="__main__")
    finally:
        sys.argv = saved
    stats["transfer"] = {
        k: list(map(int, ns)) for k, *ns in
        (line.split() for line in stream.getvalue().splitlines() if line.strip())
    }
    return json.dumps(stats, sort_keys=True)
