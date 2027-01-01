"""Visit every reachable menu branch in a separate native Gymnasium runtime.

Load only the allocator built by branch_build.py. One launch per process.
At each choice, save state in process memory, visit children in descending
action order and restore the parent before each sibling. No saved states from
the Wasm implementation or from files enter the simulation.
"""
import argparse
import ctypes as ct
import hashlib
import json
import sys
import tempfile
import time
from collections import Counter
from pathlib import Path

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('repro', type=Path)
ap.add_argument('source', type=Path)
ap.add_argument('seed', type=int)
ap.add_argument('output', type=Path)
ap.add_argument('--limit', type=int, help='stop after this many leaves, for a quick smoke test')
args = ap.parse_args()
if not __debug__:
    raise RuntimeError('Enable assertions')
sys.path.insert(0, str(args.repro.resolve()))
import replay
import Box2D._Box2D as kernel

assert (replay.gym.__version__, replay.np.__version__, replay.Box2D.__version__) == ('1.3.0','1.26.4','2.3.10')
lib = ct.CDLL(kernel.__file__)
save, load = lib.saveBranch, lib.restoreBranch
for fn in save, load:
    fn.argtypes = [ct.c_void_p, ct.c_uint]
    fn.restype = ct.c_int
seed = args.seed
tree = hashlib.sha256()
tally = dict(seed=seed, leaves=0, nodes=0, steps=0, landed=0, timeouts=0,
             depths=Counter(), durations=Counter(), actions=Counter(), samples=[])
start = time.monotonic()

def walk(obs, t, total, path):
    depth = len(path)
    while True:
        # Run all sixteen variants of the study's original Python, including
        # at frames where all switches have the same effect.
        choices = {act(edited, mask, obs) for mask in range(16)}
        assert choices and choices <= {0, 1, 2, 3}
        if len(choices) > 1:
            break
        u, = choices
        obs, r, term, trunc, _ = env.step(u)
        tally['steps'] += 1
        t += 1
        total += float(r)
        if term or trunc or t >= 1000:
            return leaf(path, t, total, term, r)

    tally['nodes'] += 1
    bits = sum(1 << i for i in choices)
    tally['actions'][str(bits)] += 1
    tree.update(bytes((bits, t & 255, t >> 8)))
    addr = int(env.world.this)
    rng = env.np_random.bit_generator
    state, shaping = rng.state, env.prev_shaping
    left, right = env.legs
    feet = left.ground_contact, right.ground_contact
    assert not env.game_over and not env.enable_wind and env.render_mode is None
    size = save(addr, depth)
    assert size >= 0
    for j, u in enumerate(sorted(choices, reverse=True)):
        if j:
            assert addr == int(env.world.this) and load(addr, depth) == size
            assert left is env.legs[0] and right is env.legs[1]
            rng.state = state
            env.prev_shaping, env.game_over = shaping, False
            left.ground_contact, right.ground_contact = feet
        nxt, r, term, trunc, _ = env.step(u)
        tally['steps'] += 1
        name = path + str(u)
        if term or trunc or t+1 >= 1000:
            leaf(name, t+1, total+float(r), term, r)
        else:
            walk(nxt, t+1, total+float(r), name)

class Stop(Exception):
    pass

def leaf(path, ticks, total, term, reward):
    landed = int(term and reward == 100)
    tally['leaves'] += 1
    index = tally['leaves']
    tally['landed'] += landed
    tally['timeouts'] += int(not term)
    tally['depths'][str(len(path))] += 1
    tally['durations'][str(ticks)] += 1
    tree.update(bytes((16+landed, ticks & 255, ticks >> 8)))
    if index == 1 or not index % 16384 or landed:
        tally['samples'].append([index, path, ticks, total, landed])
    if not index % 100000 or index in (1, 1000, 10000):
        print(index, path, tally['steps'], round(time.monotonic()-start, 1), flush=True)
    if args.limit and index >= args.limit:
        raise Stop()

with tempfile.TemporaryDirectory() as work:
    act, early, edited, *_ = replay.setup(Path(work), args.source.resolve())
    outer = replay.gym.make('LunarLander-v3')
    assert outer.spec.max_episode_steps == 1000
    env = outer.unwrapped
    env.action_space.seed(seed)
    initial, _ = env.reset(seed=seed)
    try:
        walk(initial, 0, 0., '')
        tally['complete'] = True
    except Stop:
        tally['complete'] = False
    finally:
        outer.close()

tally['tree_sha256'] = tree.hexdigest()
print({k:v for k,v in tally.items() if k != 'samples'})
args.output.write_text(json.dumps(tally, indent=2, sort_keys=True, allow_nan=False)+'\n')
