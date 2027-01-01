"""Independent, one-process scalar walks and offline hardware checks. No hardware I/O."""
import argparse
import json
import os
import sys
import time
from pathlib import Path
from prepare import ROOT, check

for name in ('VECLIB_MAXIMUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS'):
    os.environ[name] = '1'


def history(output):
    from sim import DATA
    from archive.verify import parity, rescore
    from sim.trial15 import main as reconstruction, replay
    from collections import Counter
    import numpy as np
    film = json.loads((DATA / 'trial15.json').read_text())
    cfg = json.loads((DATA / 'hardware.json').read_text())
    if (cfg['live15']['walk_sha256'] != film['sha256']['walk.onnx']
            or cfg['live15']['source_sha256'] != film['sha256']['live15.jsonl']):
        raise ValueError('Inconsistent reported graph or source digest')
    # The pinned functions print only rounded values. Read final locals as
    # each scorer returns so the report records measured, unrounded values.
    decisions, scenes, peak = {}, [], {}
    def record(frame, event, value):
        if event != 'return':
            return
        if frame.f_code is rescore.__code__:
            d = frame.f_locals
            name = d['name']
            decisions[name] = dict(packets=d['samples'], effective_seconds=float(d['duration']),
                lifts=len(d['events']), occupied_seconds=len({int(t) for t, _ in d['events']}),
                max_gap_seconds=float(d['gap']), projected_cm=100*float(d['along']),
                yaw_deg=float(np.rad2deg(np.diff(np.unwrap(d['row']['yaw'][1:])).sum())),
                last_supervisor_action=d['decision'], ten_second_pass=bool(d['passed']))
        if frame.f_code is replay.__code__ and value is not None:
            path, _ = value
            scenes.append(dict(samples=len(path), projected_cm=100*float(path[-1, 0]), yaw_deg=float(path[-1, 2])))

    for name, setup in cfg.items():
        peak[name] = parity(setup)
        print(f'{name}: graph SHA-256 checked, max reference action error {peak[name]:.6g}', flush=True)
    previous = sys.getprofile()
    try:
        sys.setprofile(record)
        for name, setup in cfg.items():
            rescore(name, setup)
        reconstruction()
    finally:
        sys.setprofile(previous)
    assert sum(v['packets'] for v in decisions.values()) == 698 and len(scenes) == 2
    assert all(x['samples'] == 270 for x in scenes)
    setups = json.loads((DATA / 'setup.json').read_text())
    assert all(row['timed_packets'] == 0 and row['stop'] == "('abort', 'current')" for row in setups)
    report = dict(archived_supervisor=decisions, synthetic_inputs_per_graph=1100,
                  graph_max_absolute_action_error=peak, trial15_sims=dict(zip(
                      ('nominal', 'fitted_to_same_trial'), scenes, strict=True)),
                  setup_summary=dict(current_stops=len(setups),
                       attempts=dict(Counter(row['requested'] for row in setups)), timed=0))
    (output / 'hardware.json').write_text(json.dumps(report, allow_nan=False, indent=2) + '\n')


def scalar(output, original, include_development):
    from sim import DATA, bench
    import numpy as np
    folder = DATA if original else DATA / 'reviewed'
    expected = []
    for section in ['fresh'] + (['scalar', 'ablation'] if include_development else []):
        expected += json.loads((folder / (section + '.json')).read_text())['runs']
    trace = []
    initial = bench.Gait.step
    plant = bench.scene(original)

    def record(self, q, g, omega, forward):
        result = initial(self, q, g, omega, forward)
        trace.append([*q, g, omega, forward, *result, *plant.d.qpos, plant.tick])
        return result

    bench.Gait.step = record
    destination = output / ('historical' if original else 'reviewed')
    destination.mkdir(exist_ok=True)
    reference = destination / 'cases.json'
    cases = []
    start = time.monotonic()
    fields = ('stage', 'surface', 'name', 'arm', 'seed')
    try:
        for pos, row in enumerate(expected):
            trace.clear()
            job = tuple(row[k] for k in fields) + (None, original)
            result = bench.case(job)
            if len(trace) > 114 or (result['stop'] == 'complete' and len(trace) != 114):
                raise ValueError('Control trace length')
            series = np.asarray(trace, '<f8').reshape((-1, 54))
            if not np.isfinite(series).all():
                raise ValueError('Non-finite observation')
            np.asarray(series, '<f8').tofile(destination / f'{pos:04}.f64')
            cases.append(dict(case=pos, given=row, native=result, commands=len(trace),
                              integration_steps=plant.tick, qpos=plant.d.qpos.tolist()))
            if (pos + 1) % 24 == 0 or pos + 1 == len(expected):
                reference.write_text(json.dumps(cases, separators=(',', ':'), allow_nan=False))
                print(f'{folder.name} {pos + 1}/{len(expected)}  elapsed={time.monotonic()-start:.1f}s'
                      f'  differing={sum(r["given"] != r["native"] for r in cases)}', flush=True)
    finally:
        bench.Gait.step = initial
    print('Native calls', sum(row['commands'] for row in cases),
          'physics steps', sum(row['integration_steps'] for row in cases))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('checkout', type=Path)
    ap.add_argument('output', type=Path, help='Temporary directory outside this repository')
    ap.add_argument('--historical', action='store_true', help='Also run the old floor initialization')
    ap.add_argument('--development', action='store_true', help='Also run all development seeds')
    ap.add_argument('--hardware', action='store_true', help='Check the four saved trials and trial 15 simulations')
    ap.add_argument('--hardware-only', action='store_true', help='Skip the scalar walk suite')
    args = ap.parse_args()
    root = args.checkout.resolve()
    check(root)
    out = args.output.resolve()
    if out.is_relative_to(ROOT.resolve()) or out.is_relative_to(root):
        ap.error('Choose an external output directory for private temporary inputs')
    out.mkdir(exist_ok=True, parents=True)
    sys.path.insert(0, str(root))
    import numpy as np
    import mujoco as mj
    print(sys.version.split()[0], np.__version__, mj.mj_versionString(), flush=True)
    if args.hardware or args.hardware_only:
        history(out)
        if args.hardware_only:
            return
    scalar(out, False, args.development)
    if args.historical:
        scalar(out, True, args.development)


if __name__ == '__main__':
    main()
