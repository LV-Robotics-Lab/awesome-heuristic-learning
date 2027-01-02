"""Look at the practice photos: how many are right on each day, and what an edit fixed and broke.

    python look.py                         the policy in policy/, all 1,200 practice photos on every day
    python look.py OLD NEW --day night     two versions on one day, with pictures of what changed (look.png)
    python look.py NEW --day clear         pictures of what is wrong (look.png)
    python look.py --record FILE           right or wrong for every photo, day, version and refused edit, for the page

The practice photos come from another collection than the ones for learning and for the gate, and anyone may look at them.
"""
import argparse
import base64
import json
import sys
from multiprocessing import get_context
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "contract"))
import world  # first: it sets one thread per process
import evaluator
import numpy as np


def practice_photo(animal, place, day):
    """Always the same noise and darkness for the same photo and day."""
    seed = evaluator.seed_for("look", f"{day}-{animal}", place)
    return world.through_the_camera(np.asarray(world.photos("practice", animal)[place]), day, np.random.default_rng(seed))


def _answers(job):
    folder, day, animal, places = job
    policy = world.ready(evaluator.load(folder))
    return [int(policy.act(practice_photo(animal, place, day))) for place in places]


def answers(folder, days=world.DAYS, workers=2):
    """{day: {animal: array of answers}} for all practice photos. 1 is cat, 0 is dog."""
    counts = {animal: len(world.photos("practice", animal)) for animal in world.ANIMALS}
    jobs = [(str(folder), day, animal, range(start, min(start + 50, counts[animal])))
            for day in days for animal in world.ANIMALS for start in range(0, counts[animal], 50)]
    with get_context("spawn").Pool(workers) as processes:
        parts = processes.map(_answers, jobs, chunksize=1)
    out = {day: {animal: [] for animal in world.ANIMALS} for day in days}
    for (_, day, animal, _), part in zip(jobs, parts):
        out[day][animal] += part
    return {day: {animal: np.array(got) for animal, got in row.items()} for day, row in out.items()}


def right(row):
    """{animal: True where the answer is right}"""
    return {animal: got == world.ANIMALS.index(animal) for animal, got in row.items()}


def summary(row):
    good = right(row)
    both = np.concatenate([good["cats"], good["dogs"]])
    return f"{both.mean():6.1%}   cats {good['cats'].mean():6.1%}   dogs {good['dogs'].mean():6.1%}"


def picture(groups, path, day, columns=16, zoom=2, most=48):
    """One block of photos per group: [(title, [(animal, place)])]. The title goes to the console, top to bottom."""
    from PIL import Image
    blocks = []
    for title, chosen in groups:
        print(f"  {title}: {len(chosen)}")
        for start in range(0, min(most, len(chosen)), columns):
            row = np.full((64, columns * 66, 3), 255, np.uint8)
            for i, (animal, place) in enumerate(chosen[start:start + columns]):
                row[:, i * 66:i * 66 + 64] = practice_photo(animal, place, day)
            blocks += [row, np.full((2, columns * 66, 3), 255, np.uint8)]
        blocks.append(np.full((8, columns * 66, 3), 128, np.uint8))
    sheet = np.concatenate(blocks)
    Image.fromarray(sheet).resize((sheet.shape[1] * zoom, sheet.shape[0] * zoom), Image.Resampling.BICUBIC).save(path)


def record(path):
    """One bit per photo, 1 for right: 600 cats, then 600 dogs. Adds what is not in the file yet."""
    table = json.loads(path.read_text()) if path.exists() else {}
    trials = [json.loads(line) for line in (ROOT / "ledger/trials.jsonl").read_text().splitlines()]
    played = {trial["round"] for trial in trials if trial["suites"]}
    refused = [folder for folder in sorted((ROOT / "ledger/rejected").iterdir()) if folder.name in played]
    done = {}
    for folder in [*sorted((ROOT / "ledger/versions").iterdir()), *refused]:
        code = (folder / "policy.py").read_bytes()
        if folder.name not in table and code in done:                                   # the same edit, tried again
            table[folder.name] = table[done[code]]
            path.write_text(json.dumps(table, indent=1))
        done.setdefault(code, folder.name)
        if folder.name not in table:
            good = {day: right(row) for day, row in answers(folder).items()}
            table[folder.name] = {day: base64.b64encode(np.packbits(np.concatenate([row["cats"], row["dogs"]]))).decode()
                                  for day, row in good.items()}
            path.write_text(json.dumps(table, indent=1))
            print(folder.name, {day: round(float(np.mean([*row["cats"], *row["dogs"]])), 3) for day, row in good.items()}, flush=True)


def main():
    parser = argparse.ArgumentParser(description="Practice photos, right and wrong.")
    parser.add_argument("versions", nargs="*", default=[str(ROOT / "policy")])
    parser.add_argument("--day", choices=world.DAYS)
    parser.add_argument("--record", type=Path, metavar="FILE")
    a = parser.parse_args()
    if a.record:
        return record(a.record)
    days = [a.day] if a.day else world.DAYS
    results = [answers(folder, days) for folder in a.versions]
    for folder, result in zip(a.versions, results):
        for day in days:
            print(f"{Path(folder).name:10s} {day:9s} {summary(result[day])}")
    if not a.day:
        return
    new = right(results[-1][a.day])
    if len(results) == 1:
        groups = [(f"{animal} called {other}", [(animal, int(i)) for i in np.flatnonzero(~new[animal])])
                  for animal, other in (("cats", "dogs"), ("dogs", "cats"))]
    else:
        old = right(results[0][a.day])
        groups = [(f"{word} {animal}", [(animal, int(i)) for i in np.flatnonzero(was & now)])
                  for animal in ("cats", "dogs")
                  for word, was, now in (("fixed", ~old[animal], new[animal]), ("broken", old[animal], ~new[animal]))]
    picture(groups, ROOT / "look.png", a.day)
    names = ROOT / "data/practice_names.json"
    if names.exists():
        named = json.loads(names.read_text())
        for title, chosen in groups:
            print(f"  {title}:", ", ".join(named[animal][place] for animal, place in chosen[:12]))


if __name__ == "__main__":
    main()
