"""Check Trinkle Arcade's frozen policies and paired test records offline."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

PIN = "7790d918b2204e32a30536128478a2c86e078c1a493cc6a77a2fd6826e09455a"
FROZEN = {"plan", "candidates", "train", "validation", "best", "baseline"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def passes(name, metrics):
    if name == "orchard":
        return metrics["peak"] >= 384
    if name == "mosaic":
        return metrics["moves"] == 60 and metrics["lines"] >= 22
    if name == "slingshot":
        return metrics["catches"] == 7 and metrics["hits"] >= 6
    raise ValueError(name)


def check_game(archive, name):
    prefix = f"upgrade/{name}/"

    def read(key):
        return json.loads(archive.read(prefix + key + ".json"))

    freeze = read("freeze")
    require(set(freeze["files"]) == {f + ".json" for f in FROZEN}, prefix + "freeze")
    for filename, expected in freeze["files"].items():
        require(sha256(archive.read(prefix + filename)).hexdigest() == expected, prefix + filename)
    winner = freeze["winner"]
    candidates, plan = read("candidates"), read("plan")
    require(candidates[winner] == read("best"), prefix + "winner")
    require(candidates["baseline"] == read("baseline"), prefix + "baseline")
    held_out = read("test-seeds")
    require(len(held_out) == plan["audit_size"] == 300, prefix + "test size")
    require(len(plan["development"]) == len(plan["validation"]) == 128, prefix + "split size")
    inputs = {"train": plan["development"], "validation": plan["validation"], "test": held_out}
    seen = set()
    for split, seeds in inputs.items():
        require(len(set(seeds)) == len(seeds) and seen.isdisjoint(seeds), prefix + split + " repeats seeds")
        seen.update(seeds)
        rows = read(split)
        expected = {"baseline", "selected"} if split == "test" else {"baseline", winner}
        require(expected <= set(rows), prefix + split + " missing policy")
        for key, record in rows.items():
            context = prefix + split + "/" + key
            require(record["task"] == name and record["seeds"] == seeds, context + " unpaired")
            trials = record["trials"]
            require(record["total"] == len(trials) == len(seeds), context + " count")
            require(all(t["passed"] is passes(name, t["metrics"]) for t in trials), context + " verdict")
            require(sum(t["passed"] for t in trials) == record["passes"], context + " passes")

    paired = read("test")
    before, after = paired["baseline"], paired["selected"]
    gains, losses = [], []
    for seed, left, right in zip(held_out, before["trials"], after["trials"]):
        if left["passed"] != right["passed"]:
            (gains if right["passed"] else losses).append(seed)
    require(before["passes"] + len(gains) - len(losses) == after["passes"], prefix + "paired change")
    if winner == "baseline":
        require(before["trials"] == after["trials"], prefix + "baseline changed")
    return [before["passes"], after["passes"], len(gains), len(losses)], losses


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="trinkle-games.zip from arcade-v1")
    path = parser.parse_args().archive
    require(sha256(path.read_bytes()).hexdigest() == PIN, "Expected the pinned arcade-v1 release archive")
    totals = [0] * 4
    print("Task           Before   After   Gained   Lost    Regressions by seed")
    with ZipFile(path) as archive:
        for game in ("orchard", "mosaic", "slingshot"):
            counts, lost = check_game(archive, game)
            totals = [a + b for a, b in zip(totals, counts)]
            print(f"{game:14} {counts[0]:6} {counts[1]:7} {counts[2]:8} {counts[3]:6}    "
                  + (", ".join(map(str, lost)) or "—"))
    print(f"All (900)      {totals[0]:6} {totals[1]:7} {totals[2]:8} {totals[3]:6}")


if __name__ == "__main__":
    main()
