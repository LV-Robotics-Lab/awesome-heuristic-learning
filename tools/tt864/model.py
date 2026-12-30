"""Rebuild the collision and mass model from the published measurements.

The only assets here are primitive shapes. Values follow Tiny Return 864, in
metres, radians and kg. The scene deliberately has no materials or textures.
"""
from pathlib import Path
import argparse
import gzip
from hashlib import sha256
import xml.etree.ElementTree as et

import numpy as np
import mujoco as mj

OUT = Path(__file__).resolve().parents[2] / 'docs/lab/tt864'


def attrs(**items):
    return {k:' '.join(map(str,v)) if isinstance(v,tuple) else str(v) for k,v in items.items()}


def arena():
    doc = et.Element('mujoco')
    et.SubElement(doc, 'compiler', angle='radian')
    et.SubElement(doc, 'option', timestep='0.001')
    root = link = et.SubElement(doc, 'worldbody')
    zero = (0,0,0)
    x, y, z = (1,0,0), (0,1,0), (0,0,1)

    def geom(kind, half, pos=zero, mass=None, **kw):
        if mass is not None:
            kw['mass']=mass
        et.SubElement(link, 'geom', **attrs(type=kind, size=half, pos=pos, **kw))

    def segment(a,b,r,mass):
        et.SubElement(link, 'geom', **attrs(type='capsule', size=r, fromto=(a,0,0,b,0,0), mass=mass))

    def joint(name,axis,limit,offset=zero,kind='hinge'):
        nonlocal link
        link = et.SubElement(link, 'body', **attrs(name=name,pos=offset))
        et.SubElement(link,'joint', **attrs(axis=axis,type=kind,range=(-limit,limit)))

    geom('box',(1.37,.7625,.02),(0,0,-.02),name='table')
    geom('box',(.002,.91,.07625),(0,0,.07625),name='net')
    geom('plane',(0,0,.01),(0,0,-.76),name='floor')
    geom('box',(1.22,1.01,.04),(-2.65,0,-.72))
    for side in [1,-1]:
        geom('box',(1.16,.041,.025),(-2.65,.84*side,-.655))
    joint('longitudinal',x,.925,(-2,0,.25),'slide')
    geom('box',(.175,.945,.045),(-.65,0,-.83),13)
    joint('lateral',y,.675,kind='slide')
    geom('box',(.155,.135,.04),(-.65,0,-.728),3)
    geom('cylinder',(.087,.254),(-.65,0,-.435),4)
    geom('box',(.389,.07,.042),(-.325,0,-.156),4.3)
    joint('pan',z,3.14)
    geom('cylinder',(.069,.035),(0,0,-.087),1.1)
    joint('roll',x,1.57)
    geom('sphere',.065,mass=1.2)
    joint('shoulder',z,3.14)
    segment(0,.405,.043,1.7)
    joint('elbow',z,2.44,(.405,0,0))
    segment(0,.38,.032,.6)
    joint('carpal',z,2.4,(.38,0,0))
    segment(0,.065,.027,.24)
    joint('racket',x,6.28)
    segment(.064,.185,.015,.065)
    geom('cylinder',(.08,.006),(.26,0,0),.125,name='bat')
    link=et.SubElement(root,'body',mocap='true',pos='0 0 2')
    geom('sphere',.02,mass=.0027,name='ball',contype=2,conaffinity=1)
    et.SubElement(et.SubElement(doc,'contact'),'exclude',body1='pan',body2='shoulder')
    return mj.MjModel.from_xml_string(et.tostring(doc,encoding='unicode'))


def verify(model, source):
    reference=mj.MjModel.from_xml_path(str(source))
    def field(m, prop):
        # The original model also has four decorative, massless shapes.
        value=getattr(m,prop)
        if prop.startswith('geom_'):
            return value[(m.geom_contype | m.geom_conaffinity).astype(bool)]
        return value
    for prop in ('nq','nv','nbody','nexclude','nmocap',
                 'body_pos','body_quat','body_ipos','body_iquat','body_parentid',
                 'body_mass','body_inertia','body_mocapid','dof_armature',
                 'jnt_axis','jnt_pos','jnt_range','jnt_type','dof_bodyid',
                 'geom_type','geom_pos','geom_quat','geom_size','geom_bodyid',
                 'geom_contype','geom_conaffinity','exclude_signature'):
        np.testing.assert_array_equal(field(model,prop),field(reference,prop),err_msg=prop)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify', type=Path, help='Path to the released robot.xml')
    args=parser.parse_args()
    assert mj.__version__ == '3.3.7'
    model=arena()
    if args.verify:
        verify(model,args.verify)
    buf=np.empty(mj.mj_sizeModel(model),np.uint8)
    mj.mj_saveModel(model,buffer=buf)
    print('arena.bin', buf.size, sha256(buf).hexdigest())
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT/'arena.bin').write_bytes(gzip.compress(buf.tobytes(),mtime=0))
