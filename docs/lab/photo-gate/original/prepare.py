"""Turns two public photo sets into small arrays, 64 x 64 pixels each. Which photo lands where is fixed by a seed.

    python prepare.py PETS CATS_AND_DOGS data         the two folders that setup.sh fetches, and where to write

    learn      photos with labels, for fitting numbers                                from cats-and-dogs
    gate       photos for the gate, drawn anew in every round                         from cats-and-dogs
    secret     photos for the release check                                           from cats-and-dogs
    practice   photos that the author of the policy may look at, also on the page     from the Oxford pets
"""
import hashlib
import json
import random
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIDE = 64
LEARN, SECRET = 4000, 3000                  # per animal. What is left goes to the gate
PRACTICE = 600


def square(path, side=SIDE):
    """The middle square of a photo, made small."""
    with Image.open(path) as image:
        image = image.convert("RGB")
        short = min(image.size)
        left, top = (image.width - short) // 2, (image.height - short) // 2
        return np.asarray(image.resize((side, side), Image.Resampling.LANCZOS, box=(left, top, left + short, top + short)))


def fingerprint(photo):
    """256 bits: is each of 16 x 16 spots brighter than its right neighbour?"""
    grey = np.asarray(Image.fromarray(photo).convert("L").resize((17, 16), Image.Resampling.BOX)).astype(int)
    return np.packbits(grey[:, 1:] > grey[:, :-1]).view(np.uint64)


def without_copies(photos):
    """Indices of the photos that are no near copy of an earlier one."""
    prints = np.stack([fingerprint(photo) for photo in photos])
    keep = []
    for i, mine in enumerate(prints):
        if i and np.bitwise_count(prints[keep] ^ mine).sum(1).min() <= 12:
            continue
        keep.append(i)
    return keep


def main():
    pets, pairs, out = (Path(argument) for argument in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    sums, names = {}, {}

    def save(name, photos):
        np.save(out / f"{name}.npy", photos)
        sums[name] = [len(photos), hashlib.sha256(photos.tobytes()).hexdigest()]
        print(name, *sums[name], flush=True)

    photos, animal = [], []
    for kind in ("cats", "dogs"):
        for path in sorted([*pairs.glob(f"data/*/{kind}/*.jpg")], key=lambda p: (p.parts[-3], p.name)):
            photos.append(square(path))
            animal.append(kind)
    photos = np.stack(photos)
    keep = without_copies(photos)
    print(f"{len(photos)} photos, {len(photos) - len(keep)} near copies left out", flush=True)
    for kind in ("cats", "dogs"):
        mine = [i for i in keep if animal[i] == kind]
        random.Random(f"pools-{kind}").shuffle(mine)
        save(f"learn_{kind}", photos[mine[:LEARN]])
        save(f"secret_{kind}", photos[mine[LEARN:LEARN + SECRET]])
        save(f"gate_{kind}", photos[mine[LEARN + SECRET:]])

    breeds = {}
    for path in sorted((pets / "images").glob("*.jpg")):
        breeds.setdefault(re.sub(r"_\d+$", "", path.stem), []).append(path)
    for kind in ("cats", "dogs"):                                   # in the pet set, cat breeds start with a capital letter
        mine = {breed: paths for breed, paths in breeds.items() if breed[0].isupper() == (kind == "cats")}
        chosen = [path for breed, paths in mine.items() for path in random.Random(breed).sample(paths, PRACTICE // len(mine))]
        random.Random(f"practice-{kind}").shuffle(chosen)
        save(f"practice_{kind}", np.stack([square(path) for path in chosen]))
        names[kind] = [path.stem for path in chosen]
    (out / "practice_names.json").write_text(json.dumps(names))
    (out / "sums.json").write_text(json.dumps(sums, indent=1))


if __name__ == "__main__":
    main()
