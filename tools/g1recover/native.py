"""Observe the original Python entry points for numeric comparisons. No rollout is used by the site."""
import argparse
import json
import os
from pathlib import Path
import sys
from unittest.mock import patch

from prepare import read, mj, np

MODES = dict(supine=(11.5, 5500), prone=(9.5, 3000), walk=(10., 2000))
# time, incoming qpos and qvel, three matrix entries, applied torques,
# outgoing qpos and qvel. Matrices are preserved exactly as the caller sees
# them, including the lag between mj_step and the next position calculation.
WIDTH = 1 + 36 + 35 + 3 + 29 + 36 + 35


def state(d):
    return np.r_[d.time, d.qpos, d.qvel, d.xmat[16, 6], d.xmat[1, 5], d.xmat[1, 2], d.ctrl]


def observe(mode, out):
    from g1_hl import g1_fall_recovery_walk as recovery, g1_standalone as solo
    sec, check = MODES[mode]
    walking = mode == "walk"
    module = solo if walking else recovery
    argv = [mode, "--seconds", str(sec)] + ([] if walking else ["--mode", mode])
    original = mj.mj_step
    trace = []

    def step(m, d):
        before = state(d)
        original(m, d)
        assert not d.warning.number.any()
        trace.append(np.r_[before, d.qpos, d.qvel])

    with patch.object(mj, "mj_step", step), patch.object(sys, "argv", argv):
        module.main()
    if mode == "supine":
        np.array(trace[:350], "<f8").tofile(out / "drop.f64")
        trace = trace[350:]
    arr = np.array(trace, "<f8")
    assert arr.shape == (round(sec * 500), WIDTH)
    arr.tofile(out / (mode + ".f64"))
    x, y, z = arr[check - 1, 104:107]
    return dict(mode=mode, steps=len(arr), check=check, x=x, y=y, z=z,
                end=arr[-1, 104:107].tolist(), velocity=arr[-1, 140:143].tolist())


def sweep(out):
    """Capture per-trial checks without changing the vectorized policy or its random stream."""
    import g1_hl.eval_lv3 as release
    Batch = release.batch.Batch
    runs = []
    controls = []
    pol = release._load_policy

    def load(kind):
        f, *args = pol(kind)

        def call(p, v, t, dt, s, k, **kw):
            if t == 0:
                controls.append(dict(pre=[], rows=[]))
            record = controls[-1]
            selected = [0] if len(p) == 32 else [0, 16, 37]
            record["pre"] = np.column_stack([x[selected] for x in vars(s).values()])
            tau = f(p, v, t, dt, s, k, **kw)
            record["rows"].append(np.column_stack([
                p[selected], v[selected], record["pre"], tau[selected],
                *(x[selected] for x in vars(s).values())
            ]))
            return tau
        return (call, *args)

    class Monitor:
        def __init__(self, m, nsim, nthread):
            assert nthread == 1
            self.b = Batch(m, nsim=nsim, nthread=nthread)
            self.q, self.v = self.b.bind("qpos"), self.b.bind("qvel")
            self.n = nsim

        def bind(self, key):
            return self.b.bind(key)

        def reset(self):
            self.b.reset()
            self.steps = 0
            self.failure = np.zeros(self.n, dtype=int)
            self.alive = np.ones(self.n, dtype=bool)
            self.vx = np.zeros(self.n)
            self.vy = np.zeros(self.n)
            self.count = np.zeros(self.n, dtype=int)

        def forward(self):
            self.b.forward()

        def step(self):
            self.b.step()
            self.steps += 1
            if self.steps % 2:
                return
            r, p, yaw = release.quat_rpy(self.q)
            self.alive &= (self.q[:, 2] > .42) & (np.abs(r) < .78) & (np.abs(p) < .78)
            self.failure[(~self.alive) & (self.failure == 0)] = self.steps
            if self.n == 32:
                vx, vy, *_ = release.omni_schedule((self.steps // 2 - 1) * .004)
                c, s = np.cos(yaw), np.sin(yaw)
                self.vx += np.where(self.alive, (c*self.v[:, 0] + s*self.v[:, 1] - vx)**2, 0.)
                self.vy += np.where(self.alive, (-s*self.v[:, 0] + c*self.v[:, 1] - vy)**2, 0.)
                self.count += self.alive
            if self.steps == (7600 if self.n == 32 else 4000):
                series = [
                    dict(trial=i+1, failure=int(self.failure[i]), end=self.q[i, :3].tolist(),
                         velocity=self.v[i, :3].tolist(),
                         rmse=[float(np.sqrt(x[i]/max(1, self.count[i]))) for x in (self.vx, self.vy)])
                    for i in range(self.n)
                ]
                runs.append(series)

    levels = (.4, .6, .8, 1., 1.2)
    with patch.object(release.batch, "Batch", Monitor), patch.object(os, "cpu_count", lambda: 1), \
         patch.object(release, "_load_policy", load):
        omni, push = release.eval_omni_and_push("graceful", push_levels=levels)
    assert len(runs) == len(controls) == 6
    print(omni, push, flush=True)
    assert [sum(not row["failure"] for row in trial) for trial in runs] == [
        omni["survived"], *(int(v.split("/")[0]) for v in push.values())
    ]
    for i, control in enumerate(controls):
        data = np.array(control["rows"], "<f8")
        n = 1 if i == 0 else 3
        assert data.shape == ((3800 if i == 0 else 2000), n, 118)
        for j, trial in enumerate(([1] if i == 0 else [1, 17, 38])):
            data[:, j, :].tofile(out / ("sweep-%d-%d.f64" % (i, trial)))
    return dict(omni=omni, push=push, levels=levels, trials=runs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("unitree", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--sweep", action="store_true")
    a = parser.parse_args()
    assert mj.__version__ == "4.2.0"
    read(a.checkout, a.unitree)
    os.environ["UNITREE_G1_SCENE_XML"] = str(a.unitree.resolve() / "unitree_robots/g1/scene_29dof.xml")
    sys.path.insert(0, str(a.checkout.resolve()))
    a.out.mkdir(parents=True, exist_ok=True)
    data = {"mujoco": mj.__version__, "numpy": np.__version__, "python": sys.version.split()[0]}
    data["main"] = [observe(key, a.out) for key in MODES]
    (a.out / "basic.json").write_text(json.dumps(data, indent=2) + "\n")
    if a.sweep:
        (a.out / "sweep.json").write_text(json.dumps(sweep(a.out), indent=2) + "\n")


if __name__ == "__main__":
    main()
