"""Derive model file hashes and seeded starting values. Ship no robot meshes."""
import argparse
import csv
from importlib import metadata
import json
from pathlib import Path
import struct
from zipfile import ZipFile

import gymnasium as gym
import gymnasium_robotics
import numpy as np
from refs import COMMIT, DEST, FILES, TASKS, digest, verify, reference

WHEEL = ('https://files.pythonhosted.org/packages/50/38/e39c578615ab06955abc8cfba6df8145976c4ec21b7c3f0791b96db24967/'
         'gymnasium_robotics-1.4.3-py3-none-any.whl')
SHA = 'f60b818e940ccf996f2dd54547b50b71fc0313772dd957d1bbc6bdc48fa0da45'
BASE = 'gymnasium_robotics/envs/assets/'
REF = '054fb72466c4cbcd3478be7d169c4bfb021f5342'


def manifest(wheel):
    # file offsets identify three short ranges inside the official PyPI wheel.
    # The reader only accepts fixed names and SHA-256 values from this list.
    blob = wheel.read_bytes()
    if digest(blob) != SHA:
        raise ValueError('Wrong official wheel')
    result = dict(url=WHEEL, sha=SHA, bytes=len(blob), revision=REF, groups=[])
    with ZipFile(wheel) as z:
        for folder in ('fetch/', 'stls/fetch/', 'textures/'):
            entries = {}
            for q in z.infolist():
                if not q.filename.startswith(BASE + folder):
                    continue
                relative = q.filename.removeprefix(BASE)
                if folder == 'textures/' and relative != 'textures/block.png':
                    continue
                if relative.endswith('reach.xml'):
                    continue
                assert q.compress_type == 8 and not q.flag_bits & 1
                h = q.header_offset
                assert blob[h:h+4] == b'PK\x03\x04'
                offset = h + 30 + sum(struct.unpack_from('<HH', blob, h+26))
                content = z.read(q)
                root = Path(gymnasium_robotics.__file__).resolve().parent / 'envs/assets'
                if content != (root / relative).read_bytes():
                    raise ValueError('Wheel and local model differ')
                entries[relative] = [offset, q.compress_size, q.file_size, digest(content)]
            start = min(v[0] for v in entries.values())
            stop = max(v[0] + v[1] for v in entries.values())
            result['groups'].append(dict(start=start, size=stop-start, files=entries,
                                         sha=digest(blob[start:stop])))
    assert [len(g['files']) for g in result['groups']] == [5, 18, 1]
    return result


def fixture(task, records):
    name, xml, first, count, versions = TASKS[task]
    env = gym.make(name)
    base = env.unwrapped
    m = base.model
    assert env.spec.max_episode_steps == 50 and base.n_substeps == 20
    assert m.opt.timestep == .002 and base.distance_threshold == .05
    assert base.block_gripper == (task != 'pick') and base.reward_type == 'sparse'
    assert m.nmocap == m.neq == 1 and m.body_mocapid[m.eq_obj1id[0]] == 0
    assert m.nq == 22 and m.nv == 21 and m.ngeom == 24 and m.na == 0
    assert m.nu == (2 if task == 'pick' else 0) and all(m.actuator_biastype > 0)
    fingers = [m.joint(f'robot0:{side}_gripper_finger_joint').id for side in ('r', 'l')]
    assert list(m.jnt_qposadr[fingers]) == list(m.jnt_dofadr[fingers]) == [13, 14]
    obj = int(m.joint('object0:joint').qposadr[0])
    info = dict(xml=xml, time=base.initial_time, qpos=base.initial_qpos.tolist(),
                qvel=base.initial_qvel.tolist(), grip=m.site('robot0:grip').id,
                obj=m.site('object0').id, weld=m.eq_data[0].tolist(),
                wrist=int(m.eq_obj2id[0]), objectIndex=obj,
                actuators=m.jnt_qposadr[m.actuator_trnid[:, 0]].tolist(), starts=[])
    for seed in range(first, first + count):
        obs, _ = env.reset(seed=seed)
        q = base.initial_qpos.copy()
        q[obj:obj+2] = obs['achieved_goal'][:2]
        assert np.array_equal(base.data.qpos, q)
        assert np.array_equal(base.data.qvel, base.initial_qvel)
        ref = records[task, versions[0], seed]
        assert np.array_equal(q[obj:obj+2], [float(ref['x']), float(ref['y'])])
        info['starts'].append([*q[obj:obj+2], *obs['desired_goal']])
    env.close()
    return info


def pack(checkout, wheel):
    src = verify(checkout)
    records = reference(src)
    gym.register_envs(gymnasium_robotics)
    packages = manifest(wheel)
    worlds = {name: fixture(name, records) for name in TASKS}
    DEST.mkdir(parents=True, exist_ok=True)
    (DEST / 'arm.py.txt').write_bytes((src / 'arm.py').read_bytes())
    (DEST / 'LICENSE-Policy.txt').write_bytes((checkout / 'LICENSE').read_bytes())
    dist = metadata.distribution('gymnasium-robotics')
    license_file = next(p for p in dist.files if p.name == 'LICENSE' and '.dist-info' in str(p))
    (DEST / 'LICENSE-Farama.txt').write_bytes(license_file.locate().read_bytes())
    with (src / 'single.csv').open(newline='') as f:
        paired = sorted(int(r['seed']) - TASKS['slide'][2] + 1 for r in csv.DictReader(f))
    assert len(set(paired)) == 52 and paired[0] == 15 and paired[-1] <= 512
    (DEST / 'paired.js').write_text('// Generated by tools/fetch/pack.py from the 52 paired starts.\n'
                                    + 'export const paired=' + json.dumps(paired) + ';\n')
    config = dict(revision=COMMIT, program=FILES['arm.py'], bridge=digest((DEST / 'bridge.py').read_bytes()),
                  wheel=packages, worlds=worlds)
    (DEST / 'fixtures.js').write_text('// Generated by tools/fetch/pack.py\nexport const fixtures=' +
                                     json.dumps(config, separators=(',', ':')) + ';\n', encoding='utf-8')
    print('Starts', {k: len(v['starts']) for k, v in worlds.items()})
    print('Wheel bytes requested', sum(g['size'] for g in packages['groups']))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('wheel', type=Path)
    pack(**vars(p.parse_args()))
