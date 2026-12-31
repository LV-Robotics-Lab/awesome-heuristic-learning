"""Probe published control targets with synthetic inputs. No simulator or hardware."""
import argparse
import hashlib
import json
import math
from pathlib import Path

SOURCE = "https://x.com/superluminary/status/2138234313678176760"
SHA = "706b6875e08907486df40367de5e74766051608b3e00e5ae712a56161814a81a"
DEPTH = (0, 0, 0, 0, 1, 1, 2, 2, 3, 2)


def walker(source):
    rows = [r.strip() for r in source.splitlines() if r.strip()]
    begin = rows.index("s=sin")
    lines = rows[begin:begin + len(DEPTH)]
    # The public post omits indentation. Check the complete text before use.
    if hashlib.sha256("\n".join(lines).encode()).hexdigest() != SHA:
        raise ValueError("Expected the ten lines of the original post")
    program = "\n".join("    " * n + row for n, row in zip(DEPTH, lines))
    ns = {k: getattr(math, k) for k in ("sin", "cos", "pi", "hypot", "atan2", "acos")}
    ns.update(__name__="probe", __builtins__={"__build_class__": __build_class__,
                                             "min": min, "max": max})
    exec(compile(program, "<verified Aria listing>", "exec"), ns)
    return ns["Walker"]


def run(factory, field=None):
    policy = factory()
    rows = []
    for i in range(300):
        obs = dict.fromkeys(["a0", "a1", "a2", "g0", "g1"], 0.)
        if field and 100 <= i < 150:
            obs[field] = .05
        action = policy.step([obs["a0"], obs["a1"], obs["a2"]], [obs["g0"], obs["g1"]])
        if len(action) != 18 or not all(map(math.isfinite, action)):
            raise ValueError(f"Invalid output at {i}")
        rows.append(action)
    return rows


def probe(factory):
    ref = run(factory)
    channels = {}
    for field in ("a0", "a1", "a2", "g0", "g1"):
        rows = run(factory, field)
        diff = [[abs(a-b) for a, b in zip(y, x)] for y, x in zip(rows, ref)]
        peaks = list(map(max, zip(*diff)))
        changed = [n for n, peak in enumerate(peaks) if peak > 1e-12]
        channels[field] = {
            "output_indices": changed, "peak_absolute_change": max(peaks),
            "frames_during": sum(max(x) > 1e-12 for x in diff[100:150]),
            "frames_after": sum(max(x) > 1e-12 for x in diff[150:]),
        }
    return {"post": SOURCE, "normalized_sha256": SHA, "steps_per_run": len(ref),
            "n_outputs": len(ref[0]), "fixed_zeros": [
                i for i, v in enumerate(zip(*ref)) if not any(v)],
            "pulse": {"value": .05, "start": 100, "stop_exclusive": 150},
            "difference_threshold": 1e-12, "sensors": channels}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="UTF-8 text of the post, preserving line breaks")
    print(json.dumps(probe(walker(parser.parse_args().source.read_text("utf-8"))),
                     ensure_ascii=False, indent=2))
