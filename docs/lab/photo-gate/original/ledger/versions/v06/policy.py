"""Cat or dog? The recipe is code. The numbers come from 8,000 labelled photos, worked out in one step, without a neural network.

act() gets one photo of 64 x 64 pixels and returns 1 for a cat and 0 for a dog.
"""
import numpy as np

SIDE = 6                        # of a patch, in pixels
STEP = 2                        # from one patch to the next
WORDS = 400                     # typical patches
CLEARLY = 0.5                   # how alike a patch and a typical patch must be to count
AREAS = 3                       # the photo is described in 3 x 3 areas
PENALTY = 3_000.0               # on large weights. Without it the weights would learn the photos by heart


def patches(photo, step=STEP):
    """All small squares of a photo, one per row, in colour. Brightness and contrast are taken out: only the pattern counts."""
    pixels = np.arange(0, len(photo) - SIDE + 1, step)[:, None] + np.arange(SIDE)
    rows = photo[pixels[:, None, :, None], pixels[None, :, None, :]].reshape(-1, 3 * SIDE * SIDE).astype(np.float32)
    rows -= rows.mean(1, keepdims=True)
    return rows / np.sqrt((rows ** 2).mean(1, keepdims=True) + 10)


def typical_patches(photos, chance):
    """Groups 200,000 random patches into WORDS kinds and returns what is needed to compare a patch with each kind."""
    places = zip(chance.integers(len(photos), size=200_000), *chance.integers(64 - SIDE + 1, size=(2, 200_000)))
    sample = np.concatenate([patches(photos[i, top:top + SIDE, left:left + SIDE]) for i, top, left in places])
    average = sample.mean(0)
    size, direction = np.linalg.eigh(np.cov((sample - average).T))
    even = (direction / np.sqrt(size + 0.1) @ direction.T).astype(np.float32)   # neighbouring pixels are alike: count that once
    sample = (sample - average) @ even
    words = sample[:WORDS] / np.linalg.norm(sample[:WORDS], axis=1, keepdims=True)
    for _ in range(12):
        likeness = sample @ words.T
        nearest = likeness.argmax(1)
        for word in range(WORDS):
            members = nearest == word
            total = likeness[members, word] @ sample[members] if members.any() else sample[chance.integers(len(sample))]
            words[word] = total / np.linalg.norm(total)
    return average, even @ words.T


def describe(photo, average, words):
    """A cat in a mirror is still a cat: the photo and its mirror image give one description."""
    return one_side(photo, average, words) + one_side(photo[:, ::-1], average, words)


def one_side(photo, average, words):
    """How much of every kind of patch, and of its opposite, there is in each of 3 x 3 areas."""
    likeness = (patches(photo) - average) @ words
    found = np.concatenate([np.maximum(likeness - CLEARLY, 0), np.maximum(-likeness - CLEARLY, 0)], axis=1)
    across = int(np.sqrt(len(found)))
    bounds = np.linspace(0, across, AREAS + 1).astype(int)
    found = found.reshape(across, across, -1)
    areas = [found[a:b, c:d].mean((0, 1)) for a, b in zip(bounds, bounds[1:]) for c, d in zip(bounds, bounds[1:])]
    return np.sqrt(np.ravel(areas))


def fit(described, labels):
    """Ridge regression: the weights whose sum comes closest to +1 for cats and -1 for dogs."""
    middle, spread = described.mean(0), described.std(0) + 1e-6
    scaled = (described - middle) / spread
    weights = np.linalg.solve(scaled.T @ scaled + PENALTY * np.eye(scaled.shape[1]), scaled.T @ (2.0 * labels - 1))
    return {"middle": middle, "spread": spread, "weights": weights}


class Policy:
    def learn(self, photos, labels):
        """Called once. Whatever it returns is kept as self.numbers."""
        average, words = typical_patches(photos, np.random.default_rng(0))
        described = np.array([describe(photo, average, words) for photo in photos])
        return {"average": average, "words": words, **fit(described, labels)}

    def act(self, photo):
        """One weight per number, added up. Above zero means cat."""
        numbers = self.numbers
        described = describe(photo, numbers["average"], numbers["words"])
        return int((described - numbers["middle"]) / numbers["spread"] @ numbers["weights"] > 0)
