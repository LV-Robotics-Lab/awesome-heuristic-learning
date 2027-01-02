"""Original, deterministic planar exploration proxy. Coordinates are grid cells."""

import json
import stat
from collections import deque
from math import hypot
from pathlib import Path
from random import Random

W, H, R, BUDGET = 35, 25, 4, 115
FEATURES = ("route", "range", "size", "unknown", "yield", "turn")
FAMILIES = ("rooms", "halls", "pillars")
DEV = tuple((name, seed) for name in FAMILIES for seed in range(4))
AXES = ((0, -1), (-1, 0), (1, 0), (0, 1))


def adjacent(p):
    x, y = p
    for a, b in AXES:
        yield (x + a, y + b)


def bfs(source, free):
    queue, parent, dist = deque([source]), {source: None}, {source: 0}
    while queue:
        node = queue.popleft()
        for n in adjacent(node):
            if n in free and n not in parent:
                queue.append(n)
                parent[n] = node
                dist[n] = dist[node] + 1
    return parent, dist


def world(family, seed):
    """Choose a start in the largest free four-connected component."""
    rng = Random(seed)
    cells = {(x, y) for x in range(1, W - 1) for y in range(1, H - 1)}
    if family in ("rooms", "halls"):
        for x in range(rng.randrange(5, 9), W - 3, 6):
            y0 = rng.randrange(2, H - 4)
            cells.difference_update((x, y) for y in range(H) if not y0 <= y < y0 + 3)
        if family == "rooms":
            for y in (8, 16):
                for x in range(1, W - 3, 6):
                    a = x + rng.randrange(1, 4)
                    cells.difference_update((i, y) for i in range(x, x + 6) if not a <= i < a + 2)
    elif family == "pillars":
        for _ in range(24):
            x, y = rng.randrange(2, W - 4), rng.randrange(2, H - 4)
            a, b = rng.randrange(1, 5), rng.randrange(1, 5)
            cells.difference_update((i, j) for i in range(x, x + a) for j in range(y, y + b))
    else:
        raise ValueError(family)
    remaining = cells.copy()
    components = []
    while remaining:
        connected = set(bfs(min(remaining), remaining)[0])
        components.append(connected)
        remaining -= connected
    free = max(components, key=len)
    return free, rng.choice(sorted(free))


# Discrete line-of-sight model, including all four immediate neighbors.
def ray(dx, dy):
    n = max(abs(dx), abs(dy))
    return tuple((round(dx * k / n), round(dy * k / n)) for k in range(1, n + 1))


DISK = tuple((x, y) for x in range(-R, R + 1) for y in range(-R, R + 1) if 0 < x * x + y * y <= R * R)
RAYS = tuple(ray(x, y) for x, y in DISK)


def scan(p, free, seen):
    seen.add(p)
    for line in RAYS:
        for dx, dy in line:
            q = p[0] + dx, p[1] + dy
            seen.add(q)
            if q not in free:
                break


def candidates(pos, known, seen, heading):
    # Only observed free cells and known/unknown mask are available here.
    parent, dist = bfs(pos, known)
    edge = {p for p in dist if p != pos and any(q not in seen for q in adjacent(p))}
    options = []
    while edge:
        seed = min(edge)
        edge.remove(seed)
        cluster = [seed]
        for x, y in cluster:
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    q = (x + a, y + b)
                    if q in edge:
                        edge.remove(q)
                        cluster.append(q)
        target = min(cluster, key=lambda p: (dist[p], p))
        q = target
        rev = []
        while q != pos:
            rev.append(q)
            q = parent[q]
        path = rev[::-1]
        x, y = target
        fog = sum(
            0 < x + a < W - 1 and 0 < y + b < H - 1 and (x + a, y + b) not in seen for a, b in DISK
        )
        first = path[0][0] - pos[0], path[0][1] - pos[1]
        features = (
            len(path),
            hypot(x - pos[0], y - pos[1]),
            len(cluster),
            fog,
            fog / len(path),
            int(heading is not None and first != heading),
        )
        options.append((features, path))
    return options


def read_policy(path):
    path = Path(path)
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_size > 4096:
        raise ValueError("expected a regular file of at most 4096 bytes")

    def unique(items):
        data = dict(items)
        if len(data) != len(items):
            raise ValueError("duplicate JSON key")
        return data

    weights = json.loads(path.read_bytes().decode("utf-8"), object_pairs_hook=unique)
    if not isinstance(weights, dict) or set(weights) != set(FEATURES):
        raise ValueError("provide exactly these weights: " + ", ".join(FEATURES))
    values = tuple(weights[k] for k in FEATURES)
    if any(type(x) not in (int, float) or not -100 <= x <= 100 for x in values):
        raise ValueError("weights must be finite numbers in [-100,100]")
    if not any(values):
        raise ValueError("a non-zero weight is required")
    return values


def run(weights, family, seed):
    free, pos = world(family, seed)
    seen = set()
    scan(pos, free, seen)
    known = seen & free
    visited = [len(known)]
    heading = None
    steps = decisions = 0
    while steps < BUDGET and len(known) < len(free):
        opts = candidates(pos, known, seen, heading)
        if not opts:
            break
        _, path = max(opts, key=lambda option: sum(w * x for w, x in zip(weights, option[0])))
        decisions += 1
        for q in path[: BUDGET - steps]:
            assert q in known and q in adjacent(pos)
            heading = q[0] - pos[0], q[1] - pos[1]
            pos = q
            steps += 1
            scan(pos, free, seen)
            known = seen & free
            visited.append(len(known))
            if len(known) == len(free):
                break
    visited.extend([visited[-1]] * (BUDGET + 1 - len(visited)))
    coverage = visited[-1] / len(free)
    auc = sum(visited[1:]) / (BUDGET * len(free))
    return {
        "family": family,
        "seed": seed,
        "coverage": coverage,
        "auc": auc,
        "reward": 0.7 * coverage + 0.3 * auc,
        "moves": steps,
        "decisions": decisions,
        "reachable": len(free),
    }


def evaluate(weights, cases):
    rows = [run(weights, *case) for case in cases]
    means = {k: sum(r[k] for r in rows) / len(rows) for k in ("reward", "coverage", "auc")}
    return means, rows
