"""Shared execution of the pinned judge and programs inside a dedicated worker."""
import ast
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import zipfile

import gymnasium as gym
from gymnasium.envs.classic_control import acrobot
from gymnasium.wrappers import TimeLimit
import numpy as np


NAMES = ("A", "B1_2", "C1_2", "B2_2", "C2_2", "B3_2", "C3_2")
ACRO = "gymnasium/envs/classic_control/acrobot.py"
WRAPPER = "gymnasium/wrappers/common.py"
CASES = {s: entry for s, *entry in json.loads(Path("/starts.json").read_bytes())}
PY_FILES = {k+".py": Path("/"+k+".py").read_text() for k in (*NAMES, "judge")}
with zipfile.ZipFile("/gym.zip") as z:
    for key in (ACRO, WRAPPER):
        PY_FILES[key] = z.read(key).decode("utf-8")
VER = [sys.version.split()[0], np.__version__, gym.__version__]
if gym.__version__ != "1.2.3" or len(CASES) != 400:
    raise ValueError("Incorrect task files")
JUDGE = {}
exec(compile(PY_FILES["judge.py"], "judge.py", "exec"), JUDGE)
PLAIN = {k: compile(PY_FILES[k+".py"], k+".py", "exec") for k in NAMES}
BARS = JUDGE["BARS"]
TICK = JUDGE["TICK"]


def raw(name):
    ns = {}
    exec(PLAIN[name], ns)
    return ns["decide"]


def arena(seed):
    kind, fingerprint, start_hex, obs_hex, rgb_sha = CASES[seed]
    g = JUDGE["make"](int(seed), "standard" if kind == "test" else "stress")
    # Gym uses NumPy sin and cos on float32 at reset. Verify the actual
    # reset state and observable input, report any observation drift.
    if g.env.unwrapped.state.astype("<f4").tobytes().hex() != start_hex:
        raise RuntimeError("Initial Acrobot state mismatch")
    if sha256(g.image()).hexdigest() != rgb_sha:
        raise RuntimeError("Initial RGB input mismatch")
    expected = np.frombuffer(bytes.fromhex(obs_hex), dtype="<f4")
    delta = np.abs(g.obs.view("<i4").astype(np.int64)-expected.view("<i4").astype(np.int64))
    g.reset_ulp = int(delta.max())
    if g.reset_ulp > 1 or (g.reset_ulp == 0) != (g.case_id == fingerprint):
        raise RuntimeError("Initial observation drift exceeds one float32 ULP")
    return g


def state(game):
    return [float(x) for x in game.env.unwrapped.state]


def positions(frame):
    return [(frame.index(TICK, k, k+771)-k)//3 for k in range(0,4626,771)]


def add_hash(digest, frame, answer):
    body = json.dumps(list(answer), sort_keys=True, ensure_ascii=True).encode()
    digest.update(frame+body+b"\n")
