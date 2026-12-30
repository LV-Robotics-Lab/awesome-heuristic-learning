"""Render an original two-puck contact sequence and its instance IDs for evaluation."""
from pathlib import Path
import argparse
import json

import mujoco as mj
import numpy as np

WIDTH,HEIGHT=640,360
COUNT=60
FRAMES_PER_SECOND=30
STEPS=20


def geometry(kind,pos,size,color,extra=''):
    def vec(values):
        return ' '.join(str(x) for x in values)
    return f'<geom type="{kind}" pos="{vec(pos)}" size="{vec(size)}" rgba="{color} 1" {extra}/>'


def decor(kind,pos,size,color):
    return geometry(kind,pos,size,color,'contype="0" conaffinity="0" mass="0"')


def puck(label,x,y,red):
    dark='.37 .042 .098' if red else '.013 .103 .258'
    main='.97 .205 .145' if red else '.023 .395 .843'
    rim='1 .614 .42' if red else '.231 .82 .95'
    body=[f'<body name="disk{label}" pos="{x} {y} .039">',
          '<joint name="x{}" type="slide" axis="1 0 0" damping=".011"/>'.format(label),
          '<joint name="y{}" type="slide" axis="0 1 0" damping=".011"/>'.format(label),
          '<joint name="r{}" type="hinge" axis="0 0 1" damping=".000095"/>'.format(label),
          geometry('cylinder',(0,0,0),(.153,.037),dark,f'name="bumper{label}" mass=".24"')]
    for radius,h,z,color in [(.154,.018,.007,main),(.152,.005,.027,rim),(.150,.004,.035,main),
                              (.136,.001,.040,rim),(.132,.001,.042,main),(.105,.002,.044,dark),
                              (.100,.002,.046,main),(.093,.001,.048,dark),(.087,.002,.051,main),
                              (.030,.001,.054,rim)]:
        body.append(decor('cylinder',(0,0,z),(radius,h),color))
    # The dots turn with the puck, revealing its orientation during contact.
    body.append(decor('cylinder',(.114,0,.045),(.012,.001),rim))
    body.append(decor('box',(.055,0,.054),(.017,.006,.001),dark))
    body.append('</body>')
    return '\n'.join(body)


def arena():
    slate='.080 .157 .202'
    edge='.143 .268 .332'
    ivory='.756 .818 .819'
    blue='.16 .52 .64'
    red='.90 .29 .22'
    doc=['''<mujoco model="Two disks">
    <compiler angle="radian"/>
    <option timestep="0.0016666666666666668" gravity="0 0 -9.81" integrator="implicitfast" cone="elliptic"/>
    <visual>
       <global offwidth="640" offheight="360"/>
       <quality shadowsize="1536" offsamples="4" numslices="64" numstacks="24"/>
       <map znear=".02" zfar="8" shadowclip="2"/>
       <headlight ambient=".39 .41 .44" diffuse=".28 .28 .26" specular=".15 .17 .2"/>
    </visual>
    <default><geom solref=".004 .31" solimp=".95 .99 .0005" friction=".2 .001 .0005"/></default>
    <worldbody>
    <camera name="arena" mode="fixed" pos="0 -.72 3.1" xyaxes="1 0 0 0 3.1 .72" fovy="27"/>
    <light type="directional" pos="-1 .4 3" dir=".56 -.47 -1" diffuse=".46 .43 .39" specular=".24 .23 .22" castshadow="true"/>
    ''',
    decor('box',(0,0,-.141),(4,4,.03),'.081 .119 .153'),
    decor('box',(0,0,-.055),(1.257,.634,.052),slate),
    decor('box',(0,0,-.008),(1.20,.58,.008),ivory)]
    # Flat rink markings. Offset the layers to avoid depth fighting.
    doc.append(decor('box',(0,0,.0005),(.0025,.575,.00025),blue))
    for radius,z,color in ((.244,.0008,blue),(.237,.001,ivory),(.025,.0012,blue),(.018,.0014,ivory)):
        doc.append(decor('cylinder',(0,0,z),(radius,.00007),color))
    for sign in (-1,1):
        accent=blue if sign==1 else red
        doc.extend([geometry('box',(0,sign*.607,.033),(1.25,.027,.050),edge,f'name="long{sign}"'),
            geometry('box',(sign*1.222,0,.033),(.03,.604,.050),slate,f'name="end{sign}"'),
            decor('box',(0,sign*.603,.081),(1.18,.023,.004),slate),
            decor('box',(sign*1.22,0,.082),(.023,.31,.004),accent)])
        for k in range(-12,13):
            doc.append(decor('box',(k*.09,sign*.603,.086),(.002,.007 if k%3 else .015,.0005),ivory))
        for side in (-1,1):
            for radius,z,color in ((.077,.00083,accent),(.071,.00105,ivory),(.014,.0012,accent)):
                doc.append(decor('cylinder',(sign*.795,side*.315,z),(radius,.00006),color))
            doc.append(decor('box',(sign*1.22,side*.60,.083),(.03,.03,.005),accent))
            doc.append(decor('cylinder',(sign*1.22,side*.51,.084),(.009,.002),ivory))
    doc.extend([puck(1,-.89,-.14,True),puck(2,.92,.235,False),'</worldbody></mujoco>'])
    return '\n'.join(doc)


def render(folder):
    assert mj.__version__=='4.2.0'
    folder.mkdir(parents=True,exist_ok=True)
    model=mj.MjModel.from_xml_string(arena())
    data=mj.MjData(model)
    data.qvel[:]=[1.22,.175,4.50,-1.13,-.155,-2.24]
    scene=mj.MjvOption()
    labels=model.geom_bodyid.copy()
    assert set(labels)=={0,1,2}
    names={};frames=[]
    with mj.Renderer(model,height=HEIGHT,width=WIDTH) as camera:
        for frame in range(COUNT):
            mj.mj_forward(model,data)
            camera.update_scene(data,camera='arena',scene_option=scene)
            camera.disable_segmentation_rendering()
            rgb=camera.render()
            camera.enable_segmentation_rendering()
            segments=camera.render()
            ids=segments[:,:,0]
            mask=labels[np.maximum(ids,0)].astype('u1')
            mask[ids<0]=0
            assert set(np.unique(mask))=={0,1,2}
            (folder/f'{frame:02d}.rgb').write_bytes(rgb.tobytes())
            (folder/f'{frame:02d}.mask').write_bytes(mask.tobytes())
            frames.append(data.qpos.tolist())
            for _ in range(STEPS):
                mj.mj_step(model,data)
                for contact in data.contact:
                    pair=sorted([model.geom(i).name for i in contact.geom])
                    names.setdefault(' + '.join(pair),data.time)
    print('Pucks',COUNT,WIDTH,HEIGHT,'contacts',names)
    assert any('bumper1 + bumper2'==key for key in names)
    (folder/'motion.json').write_text(json.dumps({'state':frames,'first':names})+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    args=parser.parse_args()
    render(args.folder)
