"""Verify PzMNo1's two complete release snapshots without running any code."""
import hashlib
import json
from pathlib import Path

TASKS = dict(jepa="jepa_arrange", disturb="jepa_perturb", marker="marker_insert", pods="airpods_insert", cube="rubiks_turn")
PINS = dict(v1="004333a71b88c6891b05b093addd19d3206a730b", v2="5a00756bd0161f524bd21f2a29b2ae99c5649360")
DIGESTS = dict(v1="51dd062001beb22ce8500e525ff731e13503997367e4508a7867ba1f30da727d", v2="d8cb7cf77985348746d7672d1d4842fb95d0c8235b42973021f25ceed3116a49")
PLANS = {
    "v1":"65a578e067c022b7105f831a8ab533dba2b490a281d8d2ec6c3ae5c0c129c6f1",
    "v2":"3c4f30fecb9cfc77e7aa4e45558f8001cbfe1c286e6670c4baa2d95fb0077686",
}
FAIL = 1778688832831675
BASE = Path(__file__).resolve().parents[2]
OUT = BASE / "docs/lab/jepa4plus1"


def verify(up):
    releases = {}
    seen = set()
    for version in PINS:
        repo = Path(up) / version
        folder = repo / "results" / ("holdout" if version == "v1" else "holdout_v2")
        frozen = (folder/"plan.json").read_bytes()
        assert hashlib.sha256(frozen).hexdigest() == PLANS[version]
        plan = json.loads(frozen)
        summary = json.loads((folder/"summary.json").read_bytes())
        assert plan["word"] == summary["word"] == "JEPA"
        assert summary["numpy"] == "2.6.0" and summary["mujoco"] == "4.2.0"
        assert plan["sha256"]["sim/policy.py"] == summary["policy_sha256"] == DIGESTS[version]
        assert summary["policy_bytes"] == (repo/"sim/policy.py").stat().st_size == (20956 if version=="v1" else 23423)
        for file, expected in plan["sha256"].items():
            assert hashlib.sha256((repo/file).read_bytes()).hexdigest() == expected, file
        tasks = {}
        for key,name in TASKS.items():
            values = json.loads((folder/(name+".json")).read_bytes())
            assert len(values)==100 and [r["seed"] for r in values]==plan["seeds"][name]
            assert sum(r["passed"] for r in values)==summary["tasks"][name]["passed"]
            assert [r["seed"] for r in values if not r["passed"]]==([FAIL] if version=="v1" and key=="cube" else [])
            for r in values:
                seed = r["seed"]
                assert seed not in seen and 2**32<=seed<2**53
                seen.add(seed)
            tasks[key]=values
        releases[version]=tasks
    assert len(seen)==1000
    for file in ("sim/env.py","sim/eval.py","sim/letters.py","eval/holdout.py","assets/agilex_piper/piper.xml"):
        assert (Path(up)/"v1"/file).read_bytes()==(Path(up)/"v2"/file).read_bytes()
    return releases


def jobs(up,mode="all"):
    releases=verify(up)
    for plan,group in releases.items():
        for key in ("cube","jepa","disturb","marker","pods"):
            for layout,record in enumerate(group[key],1):
                if mode!="all" and layout!=1 and record["seed"]!=FAIL:
                    continue
                yield plan,plan,key,layout,record
                if mode=="both" or record["seed"]==FAIL:
                    yield "v2" if plan=="v1" else "v1",plan,key,layout,record
