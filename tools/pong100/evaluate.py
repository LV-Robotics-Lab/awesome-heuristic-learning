"""Run every distinct archived policy under the original non-rendering evaluator."""

import argparse
import csv
from importlib.metadata import version
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from prepare import DIGEST, PIN, policy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    for name, target in [("gymnasium", "1.3.0"), ("ale-py", "0.12.0"), ("numpy", "2.4.6")]:
        assert version(name) == target

    def read(path, expected=None):
        src = subprocess.check_output(["git", "-C", args.checkout, "show", f"{PIN}:{path}"])
        if expected:
            assert DIGEST(src) == expected, path
        return src

    evaluator = read("eval_pong.py", "79414e67345f3b5aefe8c5ce9e504bbf30e11b04a83e29d327bb84d31cfa88be")
    trace = read("trace_pong_state_action.py", "525582dc8eff1b22eb348e07a056269ed26932af9e430bbcecaf324077dc4aca")
    expected = read("results/policy_archive_eval.csv",
                    "a9c7aa972081fb42795ace00be9b21c36b5270167c7e80a4b59822e81c225362")
    expected = list(csv.DictReader(expected.decode().splitlines()))
    assert len(expected) == 100
    programs = {}
    for i in range(1, 101):
        code = read(f"policy_archive/{i:03d}/pong_policy.py")
        programs.setdefault(code, []).append(i)
    final = read("pong_policy.py")
    assert len(programs) == 19 and programs[final][0] == 81
    matches = 0
    exact_logs = 0
    with args.output.open("w") as output:
        rows = csv.writer(output, lineterminator="\n")
        rows.writerow(["first_round", "seed", "player", "opponent", "actions", "published_trace_identical"])
        # Each distinct policy gets a fresh directory. No edits to the checkout.
        for code, rounds in sorted(programs.items(), key=lambda pair: pair[0] != final):
            policy(code)  # Check the same syntax restrictions as the action verifier.
            with tempfile.TemporaryDirectory() as work:
                root = Path(work)
                (root / "pong_policy.py").write_bytes(code)
                (root / "eval_pong.py").write_bytes(evaluator)
                (root / "trace_pong_state_action.py").write_bytes(trace)
                report = subprocess.check_output(
                    [sys.executable, "eval_pong.py", "--runs", "30", "--seed", "0",
                     "--score-limit", "11", "--max-steps", "100000"], cwd=root, text=True)
                results = re.findall(r"result=(\d+)-(\d+)", report)
                assert len(results) == 30
                for seed, (x, y) in enumerate(results):
                    path = f"eval_traces/pong_policy_trace_{seed + 1:02d}.md"
                    log = (root / path).read_bytes()
                    assert max(int(x), int(y)) == 11
                    actions = len(re.findall(rb"^\d+ ", log, re.M))
                    same = ""
                    if code == final:
                        same = int(read(path) == log)
                        exact_logs += same
                    rows.writerow([rounds[0], seed, x, y, actions, same])
                output.flush()
                stats = tuple(map(float, re.search(
                    r"average_result=([0-9.]+)-([0-9.]+)\s+average_margin=([-0-9.]+)", report).groups()))
                different = []
                for i in rounds:
                    row = expected[i - 1]
                    assert int(row["archive"]) == i
                    if stats == tuple(float(row[k]) for k in ("average_player", "average_opponent", "average_margin")):
                        matches += 1
                    else:
                        different.append(i)
                print(rounds[0], stats, "mismatches", different, flush=True)
    print(f"Matching summary rows {matches}/100, byte-identical final traces {exact_logs}/30")


if __name__ == "__main__":
    main()
