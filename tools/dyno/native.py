"""Run the original Dyno harness serially and capture state at 2 ms intervals."""
import argparse
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys

PLAYERS = ('sonnet', 'opus', 'fable', 'haiku')


def observe(work, seed, output):
    import mujoco
    import numpy as np
    assert mujoco.__version__ == '4.2.0'
    step = mujoco.mj_step
    # Read-only snapshots taken immediately before physics. The current command
    # has advanced. The previous row therefore contains the input aim.
    snapshots = np.empty((10004, 36 + 35 + 29 + 3 + 1 + 23))
    count = 0

    def record(m, d):
        nonlocal count
        assert m.opt.timestep == .002
        s = snapshots[count]
        s[:36], s[36:71], s[71:100] = d.qpos, d.qvel, d.ctrl
        g = m.sensor('imu-pelvis-angular-velocity').adr[0]
        s[100:103], s[103] = d.sensordata[g:g+3], d.time
        s[104:] = sys._getframe(1).f_locals['speed']
        step(m, d)
        count += 1
        s = snapshots[count]
        s[:36], s[36:71], s[71:100] = d.qpos, d.qvel, d.ctrl
        s[100:103], s[103], s[104:] = d.sensordata[g:g+3], d.time, 0

    mujoco.mj_step = record
    sys.argv = ['arena.py', str(work), str(seed)]
    with redirect_stdout(io.StringIO()) as buf:
        runpy.run_path('arena.py', run_name='__main__')
    row = json.loads(buf.getvalue().strip().splitlines()[-1])
    row['steps'] = count
    row['player'] = work.name
    np.save(output / f'{work.name}-{seed}.npy', snapshots[:count+1])
    print(json.dumps(row), flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('race', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--players', nargs='+', choices=PLAYERS, default=PLAYERS)
    cli.add_argument('--seeds', nargs='+', type=int, default=list(range(100, 120)))
    cli.add_argument('--work', type=Path)
    a = cli.parse_args()
    out = a.output.resolve()
    out.mkdir(exist_ok=True, parents=True)
    os.chdir(a.race.resolve())
    if a.work:
        observe(a.work, a.seeds[0], out)
    else:
        sys.path.insert(0, os.getcwd())
        import run
        for name in a.players:
            work = run.build(f'entries/{name}.dy')
            for seed in a.seeds:
                subprocess.run([sys.executable, str(Path(__file__).resolve()), os.getcwd(), str(out),
                                '--seeds', str(seed), '--work', work], check=True)
