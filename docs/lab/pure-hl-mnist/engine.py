"""A readable NumPy implementation of three Pure HL classifiers by DonaldShawnShang."""
import numpy as np


def classify(image, size, packed, n=np):
    pixels = n.asarray(image, dtype=np.float32).reshape(28, 28)
    yield 'pixels', pixels
    if size == 300:
        ink = pixels - n.mean(pixels)
        yield 'mean', ink
        for axis in range(2):
            center = int(n.mean(n.where(ink > 0)[axis]))
            ink = n.roll(ink, -center, axis)
            yield 'center', ink
            ink = ink + n.roll(ink, 1, axis)
            yield 'smooth', ink
        derivatives = n.gradient(ink)
        yield 'gradient', derivatives
        product = ink * n.gradient(derivatives)
        yield 'second', product
        spectrum = n.fft.irfftn(product)
        yield 'fft', spectrum
        features = spectrum.T[:3, :3, 0].flat[:25]
        yield 'features', features
    else:
        offset = 0 if size == 577 else -1
        steps = range(offset, offset + 3)
        stack = [n.roll(pixels, (i, j), (0, 1)) for i in steps for j in steps]
        yield 'shifts', stack
        ordered = n.sort(stack, axis=0)
        yield 'ordered', ordered
        if size == 577:
            ink = n.sum(ordered[2:7], axis=0)
            yield 'trim', ink
            mask = ink > n.mean(ink) + n.std(ink)
            yield 'mask', mask
            points = n.where(mask)
            row, col = n.where(ink > -1) - n.mean(points, axis=1)[:, None]
            yield 'coords', (row, col)
            variance, cross = n.cov(points)[0]
            scale = (variance + 12) ** 0.5 / 5.8
            across = col - cross / (variance + 12) * row
            yield 'skew', (row / scale, across / scale)
            knots = n.arange(-5, 6, 5)[:, None]
            a, b = [0.8 ** ((knots - v / scale) ** 2) for v in (row, across)]
            yield 'pools', (a, b)
            dy, dx = n.reshape(n.gradient(ink), (2, -1))
            yield 'gradient', (dy, dx)
        else:
            ink = n.clip(pixels, ordered[2], ordered[6])
            yield 'clip', ink
            for axis in range(2):
                ink += n.roll(ink, 1, axis) + n.roll(ink, -1, axis)
                yield 'blur', ink
            ink -= n.min(ink)
            mass = ink * (ink > n.max(ink) / 3)
            yield 'mass', mass
            total = n.sum(mass) + 1e-9
            row, col = [v - n.sum(mass * v) / total for v in np.mgrid[:28, :28]]
            yield 'coords', (row, col)
            variance = n.sum(mass * row * row) / total + 1
            scale = n.clip(variance ** 0.5 / 5.6, 0.7, 1.4)
            across = col - n.clip(n.sum(mass * col * row) / total / variance, -0.6, 0.6) * row
            yield 'skew', (row / scale, across / scale)
            knots = n.arange(-6, 7, 4)[:, None, None]
            a, b = [0.76 ** ((knots - v / scale) ** 2) for v in (row, across)]
            yield 'pools', (a, b)
            dy, dx = [n.roll(ink, -1, k) - n.roll(ink, 1, k) for k in (0, 1)]
            yield 'gradient', (dy, dx)
        responses = n.maximum(0, [dy, -dy, dx, -dx, dy + dx, dy - dx])
        yield 'channels', responses
        if size == 577:
            bins = n.matmul(a * responses[:, None], b.T)
            yield 'bins', bins
        else:
            bins = n.einsum('cij,yij,xij->cyx', responses, a, b)
            yield 'bins', bins
        features = n.sqrt(bins).ravel()
        yield 'features', features
    octets = n.frombuffer(packed, dtype=np.uint8)
    yield 'bytes', octets
    if size == 999:
        weights = n.reshape(divmod(octets.astype(int) - 35, 7), (10, 96)) - 3
        yield 'base7', weights
    else:
        words = n.frombuffer(packed, dtype='<u4')
        weights = words // (5 ** n.arange(10)[:, None]) % 5 - 2
        yield 'base5', weights
    costs = n.matmul(weights, features)
    yield 'costs', costs
    digit = n.argmin(costs)
    yield 'answer', (digit, costs)
