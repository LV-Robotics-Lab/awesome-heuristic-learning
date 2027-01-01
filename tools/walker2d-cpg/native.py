"""Single-worker, fixed-seed evaluation using the upstream rollout and policies."""
import argparse
import hashlib
import json
import platform
import sys
import time
from pathlib import Path

import gymnasium
import mujoco
import numpy as np

PIN = "adcd17a3662230efa7108d950cb9a1beccc01262"
HERE = Path(__file__).resolve().parent


def validate(root):
    pins = json.loads((HERE / "files.json").read_text())
    assert pins["commit"] == PIN and __debug__
    for rel, expected in pins["source"].items():
        assert hashlib.sha256((root / rel).read_bytes()).hexdigest() == expected, rel
    xml = Path(gymnasium.__file__).parent / "envs/mujoco/assets/walker2d_v5.xml"
    assert hashlib.sha256(xml.read_bytes()).hexdigest() == pins["model"]
    rows = list(map(json.loads, (root / "results/trials.jsonl").open()))
    groups = {r["policy"]:r for r in rows if r["split"] == "holdout"}
    assert [r["trial"] for r in groups.values()] == [53, 54, 55, 56, 57, 65]
    for log in groups.values():
        assert log["episodes"] == len(log["scores"]) == 50
        assert log["versions"] == dict(python=platform.python_version(),
                                       gymnasium=gymnasium.__version__,
                                       numpy=np.__version__,mujoco=mujoco.__version__)
    return groups


def run(root, output, witness, modes, seeds):
    records = validate(root)
    sys.path.insert(0,str(root))
    from hl_walker.policies import make_policy
    from hl_walker.envs import rollout, make_fast_env, SPLITS
    assert list(SPLITS["holdout"]) == list(range(1000,1050))
    if witness:
        witness.mkdir(exist_ok=True,parents=True)
    output.parent.mkdir(exist_ok=True,parents=True)
    completed = set()
    if output.exists():
        for item in map(json.loads,output.open()):
            k = (item["policy"],item["seed"])
            assert k not in completed
            completed.add(k)
    env = make_fast_env()
    start = time.monotonic()
    def state():
        return np.r_[env.data.qpos,env.data.qvel]
    try:
        with output.open("a",buffering=1) as f:
            for key in modes or records:
                ref = records[key]
                for seed in seeds or SPLITS["holdout"]:
                    assert seed in SPLITS["holdout"]
                    if (key, seed) in completed:
                        continue
                    policy = make_policy(key)
                    assert policy.params == ref["params"]
                    env.reset(seed=seed)
                    initial = state()
                    values = np.zeros((1000,24),dtype="<f8")
                    def observe(n,obs,action,info):
                        values[n-1,:6] = action
                        values[n-1,6:] = state()
                    result = rollout(policy,seed,env,on_step=observe)
                    body = values[:result.steps]
                    digest = hashlib.sha256(body[:,:6].astype("<f4").tobytes()).hexdigest()
                    qhash = hashlib.sha256(body[:,6:].tobytes()).hexdigest()
                    if witness:
                        (witness / (key+"-"+str(seed)+".bin")).write_bytes(body.tobytes())
                    recorded = ref["scores"][seed-1000]
                    item = dict(policy=key, trial=ref["trial"], **result.as_dict(), speed=result.speed,
                                recorded=recorded, exact=round(result.score,2)==recorded,
                                reset=initial.tolist(), ctrl=digest, state=qhash)
                    f.write(json.dumps(item,allow_nan=False,separators=(",",":"))+"\n")
                    print(key,seed,recorded,round(result.score,2),result.fell,item["exact"],
                          round(time.monotonic()-start,2),flush=True)
    finally:
        env.close()


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--witness",type=Path)
    p.add_argument("--modes",nargs="+")
    p.add_argument("--seeds",nargs="+",type=int)
    a=p.parse_args()
    run(a.checkout.resolve(),a.output,a.witness,a.modes,a.seeds)
