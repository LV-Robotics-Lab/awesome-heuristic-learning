"""Photo adapter: is it a cat or a dog? Replaces contract/world.py (see setup.sh).

A camera at the door takes photos of 64 x 64 pixels. One case is a tray of 20 photos, 10 cats and 10 dogs, and the score is
the number of right answers. The camera's conditions change from day to day.

The policy is code plus numbers. learn() works the numbers out, once, from 8,000 labelled photos taken on clear days.
act() gets one photo at a time. Nobody tells it which day it is, or how many cats there are.
"""
import fcntl
import hashlib
import os
import time
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")              # one thread per process: several trays run side by side
import numpy as np

DATA = Path(os.environ.get("PHOTOS", Path(__file__).resolve().parents[1] / "data"))
BUDGET_S = 3.0                  # per tray. Speed is part of the contract
LEARN_S = 900.0                 # for learn()
ANIMALS = ("dogs", "cats")      # a policy answers 0 for a dog and 1 for a cat
DAYS = ("clear", "evening", "night", "sideways")


def through_the_camera(photo, day, chance):
    """The same photo as it would look on that day. `chance` decides how dark it is, the noise, and the side it lies on."""
    if day == "clear":
        return photo
    if day == "sideways":                                       # the camera fell over, to the left or to the right
        return np.rot90(photo, 1 + 2 * int(chance.random() < 0.5)).copy()
    if day == "evening":                                        # little light, and what is left is warm
        seen = photo * (0.15 + 0.2 * chance.random()) * np.array([1.0, 0.72, 0.45]) + chance.normal(0, 3, photo.shape)
    if day == "night":                                          # a night camera: no colour, more noise
        grey = photo @ np.array([0.299, 0.587, 0.114])
        seen = np.repeat((grey * (0.5 + 0.4 * chance.random()) + chance.normal(0, 12, grey.shape))[:, :, None], 3, axis=2)
    return np.clip(seen + 0.5, 0, 255).astype(np.uint8)


def photos(pool, animal):
    return np.load(DATA / f"{pool}_{animal}.npy", mmap_mode="r")


def learning_photos():
    """8,000 clear photos in a mixed order, and a label for each: 1 for a cat, 0 for a dog."""
    everything = np.concatenate([photos("learn", animal) for animal in ANIMALS])
    labels = np.repeat([0, 1], [len(photos("learn", animal)) for animal in ANIMALS])
    order = np.random.default_rng(0).permutation(len(labels))
    return everything[order], labels[order]


def with_numbers(policy):
    """Gives the policy its learned numbers. They are worked out once per version and kept in data/numbers."""
    source = Path(policy.learn.__code__.co_filename)
    store = DATA / "numbers" / f"{hashlib.sha256(source.read_bytes()).hexdigest()[:16]}.npz"
    store.parent.mkdir(exist_ok=True)
    with open(store.with_suffix(".lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)                        # the first process works, the others wait
        if not store.exists():
            begin = time.monotonic()
            numbers = {name: np.asarray(value) for name, value in policy.learn(*learning_photos()).items()}
            seconds = time.monotonic() - begin
            if seconds > LEARN_S:
                raise TimeoutError(f"learn() took {seconds:.0f} s, the limit is {LEARN_S:.0f}")
            np.savez(store.with_suffix(".part.npz"), **numbers)
            store.with_suffix(".part.npz").rename(store)
    with np.load(store, allow_pickle=False) as stored:
        policy.numbers = {name: stored[name] for name in stored.files}
    return policy


_ready = {}                     # one policy with its numbers per version and process


def ready(policy):
    key = policy.learn.__code__.co_filename
    if key not in _ready:
        _ready[key] = with_numbers(policy)
    return _ready[key]


def tray(case):
    """20 photos in a mixed order, as seen on the day of the case: [(animal, place in its pool, photo)]"""
    chance = np.random.default_rng(case["seed"])
    chosen = [(animal, int(place)) for animal in ANIMALS
              for place in chance.choice(len(photos(case["pool"], animal)), 10, replace=False)]
    return [(*chosen[i], through_the_camera(np.asarray(photos(case["pool"], chosen[i][0])[chosen[i][1]]), case["name"], chance))
            for i in chance.permutation(20)]


def episode(policy, case, watch=None):
    shown = tray(case)
    policy = ready(policy)
    begin = time.monotonic()
    marks, right = "", dict.fromkeys(ANIMALS, 0)
    for animal, place, photo in shown:
        answer = int(policy.act(photo))
        good = ANIMALS[answer] == animal
        marks += "01"[good]
        right[animal] += good
        if watch:
            watch(animal, place, photo, answer, good)
    return {"score": sum(right.values()), "steps": len(shown), "slow": time.monotonic() - begin > BUDGET_S,
            "parts": right, "marks": marks}


def explain(policy, case):
    """Which practice photos it got wrong. Practice photos may be looked at: look.py draws them."""
    wrong = []

    def watch(animal, place, photo, answer, good):
        if not good:
            light, spread = photo.mean(), photo.std()
            wrong.append(f"{animal[:-1]} {place} called a {ANIMALS[answer][:-1]} (brightness {light:.0f}, contrast {spread:.0f})")

    result = episode(policy, case, watch)
    return f"{result['score']} of {result['steps']} right, by animal {result['parts']}. Wrong: " + "; ".join(wrong)
