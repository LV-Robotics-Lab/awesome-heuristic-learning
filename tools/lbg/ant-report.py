"""Verify independent and matched-input checks before writing the public Ant report."""
from argparse import ArgumentParser
import json
from pathlib import Path
from statistics import mean
from gait import recorded

HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "ant-verification.json"
KEYS = ["firstObservationDifference", "firstActionDifference", "firstPositionDifference",
        "firstScoreDifference", "firstWinnerDifference"]


def require(predicate, label):
    if not predicate:
        raise ValueError(label)


def report(root, logs):
    archive = recorded(root / "mujoco/ant")
    versions, noise = set(), []
    runs, plans, gaits = {}, {}, {}
    for line in (line for file in logs for line in file.read_text().splitlines() if line.strip()):
        if not line.startswith("{"):
            require(len(line.split(".")) == 4 and line.replace(".", "").isdecimal(), line)
            versions.add(line)
            continue
        row = json.loads(line)
        if "draws" in row:
            noise.append(row)
            continue
        episode = row["episode"]
        if row["mode"] == "matched":
            require(row["winners"] == 1000 and row["actions"] == 8000 and row["maxAction"] == 0, row)
            require(0 <= row["maxObjective"] < 1e-9, row)
            table = plans
        else:
            require(row["mode"] == "closed" and row["steps"] == 1000, row)
            require(all(row[k] is None for k in KEYS), row)
            require(row["browser"] == row["native"], row)
            if "trial" in row:
                trial = row["trial"]
                original = archive[trial]
                require(original["scores"][episode-1] == row["browser"], row)
                require(original["x_positions"][episode-1] == row["x"], row)
                table = gaits.setdefault(trial, {})
            else:
                table = runs
        require(episode not in table, f"Repeated episode {row}")
        table[episode] = row
    require(len(versions) == 1, versions)
    require(noise and all(n == noise[0] for n in noise), noise)
    require(noise[0]["draws"] == 7600000 and noise[0]["max"] < 1e-14, noise)
    require(archive.keys() == gaits.keys(), "Missing version")
    indices = range(1, 6)
    for table in [runs, plans, *gaits.values()]:
        require(set(indices) == table.keys(), "Missing episode")
    scores = [runs[i]["browser"] for i in indices]
    require([round(fn(scores), 3) for fn in (min, mean, max)] == [5776.805, 6005.521, 6146.208], scores)
    return {
        "chrome": versions.pop(), "noise": noise[0],
        "matched": [plans[i] for i in indices], "closed": [runs[i] for i in indices],
        "gaits": [
            {"trial": k, "name": entry["trial_name"], "steps": sum(row["steps"] for row in gaits[k].values()),
             "first_differences": {key: next((r[key] for r in gaits[k].values() if r[key] is not None), None)
                                   for key in KEYS if key != "firstWinnerDifference"},
             "returns": [gaits[k][i]["browser"] for i in indices],
             "x": [gaits[k][i]["x"] for i in indices]}
            for k, entry in archive.items()
        ],
        "steps": 55000, "applied_motor_values": 440000,
        "archived_gait_scores_and_distances_matched": 50,
    }


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("repository", type=Path)
    parser.add_argument("logs", nargs="+", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    doc = report(args.repository, args.logs)
    if args.write:
        OUTPUT.write_text(json.dumps(doc, indent=2) + "\n")
    else:
        require(doc == json.loads(OUTPUT.read_text()), "Results differ from the checked-in report")
    print(doc["steps"], "steps,", doc["applied_motor_values"], "motor values,", len(doc["gaits"]), "gaits and MPC")
