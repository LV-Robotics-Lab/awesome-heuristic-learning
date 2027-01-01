"""Use the release's own episode generation. Import the pinned repo first."""
from pathlib import Path
import os
import sys

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs' / 'lab' / 'bimanual-hl'
PIN = '5ef2e551013834c5b08f0bb1a9411218558f9f1c'
POLICIES = {'r13': 'hl.policy', 'v1': 'releases.release_sim_v1', 'r12': 'releases.release_r12'}


def prepare(src):
    if sys.platform == 'darwin':
        os.environ.setdefault('MUJOCO_GL', 'cgl')
    sys.path.insert(0, str(src.resolve()))
    import cv2
    import mujoco
    cv2.setNumThreads(1)
    if mujoco.__version__ != '3.6.0':
        raise ValueError('MuJoCo 3.6.0 required')
    return mujoco


def episodes():
    from hl.golden_regressions import load_golden_suite
    from hl.scenario_generator import DistributionConfig, default_distribution_for_suite, generate_manifest
    cases = load_golden_suite(task='lid_open')
    dist = default_distribution_for_suite('dev')
    config = DistributionConfig(**{**dist.__dict__, 'max_simulated_tips': 0, 'occupancy_modes': ('lid_open',)})
    dev = generate_manifest(10000, 16, suite='dev', distribution=config)
    rows = [(c.case_id, c.episode) for c in cases]
    rows.extend(('dev_' + str(e.seed), e) for e in dev.episodes)
    assert len(rows) == 38
    return rows
