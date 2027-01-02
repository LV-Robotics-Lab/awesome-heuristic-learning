"""Regenerate the 25 m race from the two pinned upstream checkouts."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct
import sys
from xml.etree import ElementTree as ET

import mujoco
import numpy as np

GAME = 'bd4a1040b128849f55e93d8064da3abf6da20858'
SIM = '1f10033e32ef99e62a90f5f45a544833839161df'
PUB = Path(__file__).resolve().parents[2] / 'docs/lab/olympics'
POLICIES = {'A436': 'evidence/sprint/a436.py', 'C321': 'controllers/sprint_100m.py'}


def pack_mesh(raw):
    """Index identical XYZ triples, preserving IEEE bytes and face order.

    MuJoCo ignores STL face normals and per-face attributes. The round trip
    check below compares every mesh, hull, BVH and dynamic array.
    """
    count = struct.unpack_from('<I', raw, 80)[0]
    assert len(raw) == 84 + 50 * count
    xyz = {}
    faces = []
    stl = bytearray(len(raw))
    stl[80:84] = raw[80:84]
    for k in range(96, len(raw), 50):
        stl[k:k+36] = raw[k:k+36]
        for j in range(k, k+36, 12):
            v = raw[j:j+12]
            faces.append(xyz.setdefault(v, len(xyz)))
    assert len(xyz) < 65536
    out = b''.join(xyz) + np.asarray(faces, dtype='<u2').tobytes()
    return out, bytes(stl), (len(xyz), count)


def shell(m):
    """Draw the complete robot with fewer triangles. Never used by physics."""
    import fast_simplification
    layout, stream = {}, bytearray()
    for i in range(m.ngeom):
        if m.geom_group[i]!=2 or m.geom_dataid[i]<0:
            continue
        k=m.geom_dataid[i]
        v,f=m.mesh_vertadr[k],m.mesh_faceadr[k]
        vertices=m.mesh_vert[v:v+m.mesh_vertnum[k]].astype('d')
        faces=m.mesh_face[f:f+m.mesh_facenum[k]].copy()
        target=int(np.clip(np.ptp(vertices,axis=0).max()*9500,250,3600))
        if len(faces)>target:
            vertices,faces=fast_simplification.simplify(vertices,faces,target_count=target)
        assert len(vertices)<65536 and len(vertices)>0 and len(faces)
        # Float32 positions in body-local coordinates. The renderer reads
        # the actual integrated body position and orientation from MuJoCo.
        rotation=np.empty(9)
        mujoco.mju_quat2Mat(rotation,m.geom_quat[i])
        vertices=vertices @ rotation.reshape(3,3).T + m.geom_pos[i]
        layout[int(i)] = [len(vertices),len(faces)]
        stream.extend(vertices.astype('<f4').tobytes())
        stream.extend(faces.astype('<u2').tobytes())
        while len(stream)%4:
            stream.append(0)
    return layout,gzip.compress(stream,compresslevel=9,mtime=0)


def model(sim):
    from olympics.events.sprint_100m.event import Sprint100mEvent
    assert mujoco.__version__ == '4.1.0'
    event = Sprint100mEvent()
    spec = event.build_spec(0)
    spec.option.timestep = event.META.physics_dt
    m = spec.compile()
    g1 = sim / 'assets/menagerie/unitree_g1'
    # Preserve all precision in G1's inertial, visual and joint attributes.
    # Only add stadium elements and the benchmark's keyframe/site changes.
    root = ET.parse(g1 / 'g1_with_hands.xml').getroot()
    expanded = ET.fromstring(spec.to_xml())
    root.find('option').set('timestep', repr(m.opt.timestep))
    world = root.find('worldbody')
    for node in expanded.find('worldbody'):
        if node.tag != 'body':
            world.append(node)
    root.find('asset').append(expanded.find('asset/texture'))
    root.find('.//body[@name="torso_link"]').append(expanded.find('.//camera[@name="ego_head"]'))
    for i, geom in enumerate(world.findall('geom')):
        assert m.geom_bodyid[i] == 0
        geom.set('pos', ' '.join(map(str, m.geom_pos[i].tolist())))
        geom.set('quat', ' '.join(map(str, m.geom_quat[i].tolist())))
    for site in ('left_palm', 'right_palm', 'head_top'):
        body = expanded.find(f'.//body/site[@name="{site}"]/..')
        parent = root.find(f".//body[@name='{body.get('name')}']")
        marker = body.find(f'site[@name="{site}"]')
        marker.set('size', ' '.join(map(str,m.site(site).size.tolist())))
        parent.append(marker)
    for name in ('ctrl', 'qpos'):
        row = getattr(m, 'key_' + name)[0]
        root.find('keyframe/key').set(name, ' '.join(map(str, row.tolist())))
    # Restore the full precision of world-plane contact parameters.
    for name in ('track_floor', 'track_substrate'):
        item = root.find(f'worldbody/geom[@name="{name}"]')
        for key in ('friction', 'solref', 'solimp'):
            item.set(key, ' '.join(map(str, getattr(m.geom(name), key).tolist())))
    doc = ET.tostring(root, encoding='utf-8')
    pack, meshes, assets = bytearray(), [], {}
    for mesh in root.findall('asset/mesh'):
        key = 'assets/' + mesh.attrib['file']
        block, stl, index = pack_mesh((g1 / key).read_bytes())
        assets[key] = stl
        meshes.append([key, *index])
        pack.extend(block)
    rebuilt = mujoco.MjModel.from_xml_string(doc.decode(), assets=assets)
    # Do not permit solver, joint, body, geometry, mesh or collision changes.
    exclusions = ('_sizes', 'cam_', 'light_', 'paths', 'mesh_pathadr', 'path_')
    differences = []
    for key in dir(m):
        arr = getattr(m, key)
        if not isinstance(arr, np.ndarray) or key.startswith(exclusions):
            continue
        alt = getattr(rebuilt, key)
        if not np.array_equal(arr, alt, equal_nan=True):
            delta = np.max(np.abs(arr-alt)) if arr.shape == alt.shape else 'shape'
            differences.append((key, str(delta)))
    print('Array differences', differences)
    assert not differences
    names = {k: [getattr(m, k)(i).name for i in range(getattr(m, 'n'+k))]
             for k in ('body','geom','key','actuator','site')}
    names['joint'] = [m.joint(i).name for i in range(m.njnt)]
    info = {key: getattr(m, key).tolist() for key in (
        'body_rootid', 'body_mass', 'geom_bodyid', 'actuator_trnid', 'key_ctrl',
        'jnt_qposadr', 'jnt_dofadr', 'actuator_ctrllimited', 'actuator_ctrlrange')}
    info.update({key: getattr(m, key) for key in ('nq','nv','nu','nbody','ngeom','nsite','nsensordata')})
    info.update(names=names, meshes=meshes, dt=m.opt.timestep, gravity=m.opt.gravity.tolist())
    print('Unitree', len(assets), 'meshes,', len(pack), 'indexed bytes')
    info["shell"], surfaces = shell(m)
    return {'shell.bin': surfaces, 'track.xml': doc, 'track.json': compact(info).encode(),
            'athlete.bin': gzip.compress(pack, compresslevel=9, mtime=0)}


def compact(data):
    return json.dumps(data, separators=(',',':'), ensure_ascii=False)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def build(game, sim):
    sys.path.insert(0, str(sim / 'src'))
    files = {}
    def record(root, key, local=None):
        url = (f'https://github.com/ZaclingChang/Heuristic-Olympics/blob/{GAME}/'
               if root == game else f'https://github.com/AgentExams/OlympicBench/blob/{SIM}/')
        raw = (root / key).read_bytes()
        target = local or key.removeprefix('src/')
        name = 'src/' + target + ('.txt' if not target.endswith('.txt') else '')
        (PUB / name).parent.mkdir(exist_ok=True, parents=True)
        (PUB / name).write_bytes(raw)
        files[target] = [name, digest(raw), url+key]
    for label, src in POLICIES.items():
        record(game, src, label+'.py')
    for src in ('LICENSE','NOTICE.md','licenses/Unitree-G1.txt'):
        record(game, src)
    record(sim, 'LICENSE', 'OlympicBench-LICENSE.txt')
    for key in ('core/base_event','core/athletics','core/robot_loader','core/physics_hooks',
                'core/sensor_wrapper','core/integrity','sdk/policy_api','sdk/grip','sdk/standing',
                'sdk/__init__','events/sprint_100m/event'):
        record(sim, 'src/olympics/'+key+'.py')
    bundles = model(sim)
    for key, raw in bundles.items():
        (PUB / key).write_bytes(raw)
    seeds = [62055] + json.loads((game/'evidence/sprint/seeds.json').read_text())['seeds']
    assert len(seeds) == len(set(seeds)) == 33
    data = {key:digest(raw) for key,raw in bundles.items()}
    data['engine'] = digest(gzip.decompress((PUB.parent/'vendor/mj41/mujoco.bin').read_bytes()))
    (PUB/'files.js').write_text('// Generated by tools/olympics/build.py\nexport const files='
        + json.dumps(files,indent=2) + ';\nexport const bundles=' + json.dumps(data,indent=2)
        + ';\nexport const seeds=' + compact(seeds)+';\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('game', type=Path)
    parser.add_argument('sim', type=Path)
    args = parser.parse_args()
    build(args.game.resolve(), args.sim.resolve())
