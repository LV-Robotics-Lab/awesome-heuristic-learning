"""Export scalar score summaries for display after a completed browser run."""
from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path

START = 11937686784


def fields(record):
    a = record.get("audit")
    assert record["passed"] == bool(a)
    assert a or record["floor"] is not None
    return [
        int(record["passed"]), round(record["turns"], 8), record["floor"] or 0,
        a["verified_turns"] if a else None,
        round(a["final_5s_sweep"], 8) if a else None,
        int(a["passed"]) if a else None
    ]


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("native", type=Path)
    p.add_argument("dest", type=Path)
    args = p.parse_args()
    rows = [json.loads(line) for line in args.native.read_text().splitlines()]
    assert len(rows) == 1024 and all(r["version"] == rows[0]["version"] for r in rows)
    table = {r["seed"]: [fields(r["ws"]), fields(r["base"])] for r in rows}
    info = dict(
        runtime=rows[0]["version"], variants=["30019", "365"],
        fields=["formal", "effective_turns", "floor_step_or_zero", "verified", "final_5s", "additional"],
        seeds={s: table[s] for s in range(START, START + 1024)})
    payload = (json.dumps(info, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    args.dest.write_bytes(payload)
    print(hashlib.sha256(payload).hexdigest())


if __name__ == "__main__":
    main()
