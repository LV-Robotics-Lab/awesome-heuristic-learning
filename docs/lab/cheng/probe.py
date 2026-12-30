"""Planar sensing probe. Surface specifications from YQ's MIT jepa-rgb,
peers/probes.py at 4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44.
See ../gaofive/LICENSE-Jiaren.txt. Uses the same paused play() as contact mode.
"""


def sample_surfaces(task, x, y):
    global answer
    assert request[0] == 'C'
    parts, tiles = [], []

    def plate(where, w, d, height, color=1, movable=True):
        u, v = np.mgrid[-w:w + 1, -d:d + 1]
        change = complex(x, y) if movable else 0j
        points = (where + u + 1j * v + change).ravel()
        parts.append((points, np.full(points.shape, height), np.full(points.shape, color)))
        center = where + change
        tiles.append([center.real, center.imag, w, d, height, color, movable])

    if task in ('letters', 'push'):
        for j in range(4):
            plate(-138 + j * 87 + 89j, 5 + j, 14 - j, 30)
        plate(-110j, 49, 6, 0, 28, False)
    elif task == 'cube':
        plate(0, 21, 21, 54)
    elif task == 'marker':
        plate(-115 - 24j, 47, 5, 16)
        plate(121 + 26j, 5, 47, 16)
        plate(145 + 120j, 25, 25, 233, movable=False)
    elif task == 'bud':
        plate(114, 22, 19, 19, movable=False)
        for sign in (-1, 1):
            plate(-111 + sign * 63j, 6, 10, 31)
    else:
        raise ValueError('unknown probe')

    answer = helpers.Cloud(*(np.concatenate(row) for row in zip(*parts)))
    return encode(dict(tiles=tiles, count=len(answer.p)))


trace(sample_surfaces.__code__, 'sample_surfaces')
for child in sample_surfaces.__code__.co_consts:
    if isinstance(child, types.CodeType) and child.co_name == 'plate':
        trace(child, 'plate')
