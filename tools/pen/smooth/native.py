"""Read approved Leo HL checkout. Export deterministic episode inputs, run native references."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import sys

import mujoco as mj
import numpy as np

root = Path(sys.argv[1]).resolve()
dest = Path(__file__).resolve().parents[3] / "docs/lab/pen/smooth"
def digest(data):
    return hashlib.sha256(data).hexdigest()

pins = {
    "bench/pen_spin_env.py": "872e402f0b2ddcd3938559c8c250339f3df147c6ac88c532772f6f3c799c6132",
    "bench/suites.py": "8d403fd41d8f68f29cd1c2ff17b8d7d660c2f2f438a99e3143288502bb1e6377",
    "policies/hl_smooth_sub600b.py": "037fb3aca5ec9065cdb385f2221141b1efbf63a00093c3b5f87f929e3cded6fc",
    "policies/hl_v2_hybrid.py": "1bd9187807fd76e884f2c551c3703b90673f6dc955b7c7888850be071665d397",
    "upstream/beating-neural-nets/unitree/scene.npz": "04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc",
    "upstream/beating-neural-nets/unitree/365b.py": "03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b",
}
for f, sha in pins.items():
    if digest((root / f).read_bytes()) != sha:
        raise ValueError(f)
sys.path.insert(0, str(root))
from bench import pen_spin_env as env

seeds = [200000, 845230, 845231, 845232, 845233]
suites = dict(low="low_friction", nominal="nominal", sweep="friction_sweep", poke="poke",
              mass="mass_sweep", mixed="full_dr")
policies = dict(smooth="policies/hl_smooth_sub600b.py",
                hybrid="policies/hl_v2_hybrid.py", base="upstream/beating-neural-nets/unitree/365b.py")

def record():
    # First seed is from Leo's public comparison clip. The rest are consecutive holdout starts.
    records = []
    for seed in seeds:
        for name, suite in suites.items():
            for mode, path in policies.items():
                r = env.run_episode(str(root/path), suite, seed)
                record = dict(seed=seed, suite=name, policy=mode, passed=r.passed, turns=r.turns,
                              survival=r.survival_s, contact=r.first_contact_s, warning=r.warning)
                records.append(record)
                print(record, flush=True)
                Path(sys.argv[2]).write_text(json.dumps(records, indent=1) + "\n")

def delta(raw, model):
    # Preserve constants recomputed by mj_setConst for the exact mass in each episode.
    out = np.empty(mj.mj_sizeModel(model), dtype=np.uint8)
    mj.mj_saveModel(model, buffer=out)
    assert len(out) == len(raw)
    at = np.flatnonzero(out != np.frombuffer(raw, np.uint8))
    patches = []
    if len(at):
        for group in np.split(at, np.flatnonzero(np.diff(at)>10)+1):
            patches.append([int(group[0]), base64.b64encode(out[group[0]:group[-1]+1]).decode()])
    return dict(patches=patches, hash=digest(out))

def inputs():
    env._WORKER_CACHE.clear()
    scene = env._load_base_scene(False)
    raw = np.load(env.SCENE_PATH)["mjb"].tobytes()
    m, d = scene["model"], scene["data"]
    assert env.PALM_BODY_ID == 1 and env.PEN_BODY_ID == 24
    assert np.array_equal(scene["hand_geoms"], np.arange(1,48))
    cfg = {}
    for seed in seeds:
        eye, rng, bias, rot = env.reset_drop(m, d, seed)
        q = d.qpos[22:].tolist()
        # Save random draws only. Position and axis are measured in the live world each tick.
        noise = np.empty((3000, 12), dtype="<f8")
        for row in noise:
            row[:3] = rng.uniform(-0.002, 0.002, 3)
            row[3:] = (env._wobble_mat(rng, 0.015) @ rot).ravel()
        (dest / f"{seed}.bin").write_bytes(gzip.compress(noise.tobytes(), mtime=0))
        cfg[seed] = dict(q=q, eye=eye, bias=bias.tolist(), noise=digest(noise))
        for name, suite in suites.items():
            f, mass, loss, pokes = env._sample_perturbation(env.SUITES[suite], seed)
            m.body_mass[24] = scene["base_pen_mass"] * mass
            m.body_inertia[24] = scene["base_pen_inertia"] * mass
            mj.mj_setConst(m, d)
            static, dynamic = scene["static"] * loss, scene["dynamic"] * loss
            cfg[seed][name] = dict(friction=f, mass=mass, joint=loss, pokes=pokes,
                                   static=static.tolist(), kinetic=dynamic.tolist(), span=(static-dynamic).tolist(),
                                   **delta(raw, m))
    for mode in ("smooth", "hybrid"):
        path = policies[mode]
        shutil.copyfile(root/path, dest/(mode+".py.txt"))
    shutil.copyfile(root/"LICENSE", dest/"LICENSE.txt")
    encoded = json.dumps(cfg, separators=(",",":"))
    (dest / "starts.bin").write_bytes(gzip.compress(encoded.encode(), mtime=0))
    print(digest(encoded.encode()))

if sys.argv[2] == "inputs":
    inputs()
else:
    record()
