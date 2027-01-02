"""Build the fixed input to G1 balance after URDF loading and finger reduction."""
from pathlib import Path
import hashlib
import json
import math
import sys

import numpy as np
import pinocchio as pin

root, dest = map(Path, sys.argv[1:])
dest.mkdir(exist_ok=True, parents=True)
urdf = (root/'src/code_as_wbc/assets/robot.urdf').read_bytes()
assert pin.__version__ == '2.7.0'
assert hashlib.sha256(urdf).hexdigest() == '97da67732d067c3147fc5fb7b7bafc8982718f4e7f8c92ff82266a4d9c07200d'
full = pin.buildModelFromXML(urdf.decode(), pin.JointModelFreeFlyer())
locked = [i for i, name in enumerate(full.names) if '_hand_' in name]
model = pin.buildReducedModel(full, locked, pin.neutral(full))
assert (model.nq, model.nv, model.njoints, model.nframes) == (36, 35, 31, 107)
# Decimal strings for arbitrary matrices can change the last bit.
def numbers(a):
    vals = np.asarray(a).reshape(-1)
    assert np.isfinite(vals).all()
    return ','.join(float(x).hex() for x in vals)
def mat(r):
    return '(Eigen::Matrix3d()<<'+numbers(r)+').finished()'
def vec(v):
    return 'Eigen::Vector3d('+numbers(v)+')'
def transform(p):
    return f'pinocchio::SE3({mat(p.rotation)},{vec(p.translation)})'
def inertia(v):
    return f'pinocchio::Inertia({numbers(v.mass)},{vec(v.lever)},{mat(v.inertia)})'

st = ['// Generated from robot.urdf with Pinocchio 2.7.0.',
      'pinocchio::Model reduced;',
      f'reduced.name={json.dumps(model.name)};']
for j in range(1, model.njoints):
    joint = model.joints[j].shortname()
    assert joint in ('JointModelFreeFlyer','JointModelRX','JointModelRY','JointModelRZ')
    st.append(f'reduced.addJoint({model.parents[j]},pinocchio::{joint}(),{transform(model.jointPlacements[j])},{json.dumps(model.names[j])});')
    st.append(f'reduced.inertias[{j}]={inertia(model.inertias[j])};')
for f in list(model.frames)[1:]:
    st.append(f'reduced.addFrame(pinocchio::Frame({json.dumps(f.name)},{f.parent},{f.previousFrame},{transform(f.placement)},static_cast<pinocchio::FrameType>({int(f.type)}),{inertia(f.inertia)}),false);')
for k in ('friction','damping','effortLimit','velocityLimit','lowerPositionLimit','upperPositionLimit','rotorInertia','rotorGearRatio'):
    st.append(f'reduced.{k}<<{numbers(getattr(model,k))};')
st.append(f'reduced.nbodies={model.nbodies};')
(dest/'fixed-model.hpp').write_text('\n'.join(st)+'\n')
