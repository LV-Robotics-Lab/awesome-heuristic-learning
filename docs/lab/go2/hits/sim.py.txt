"""Three independently hinged passive bobs, gravity and a free-base Go2."""
from pathlib import Path
import ctypes as c
import hashlib
import math
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
from functools import lru_cache

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parent
DT = .002
LEGS = ('FL', 'FR', 'RL', 'RR')
STATIONS = (1.45,3.25,5.05)
N = 26
WIDTH = .27
LENGTH = 1.07
RADIUS = .18
FINISH = 6.40
LIMIT = 6250

@lru_cache(None)
def compile_policy(file='policy.cpp'):
    src = ROOT / file
    build = ROOT / '.build'
    build.mkdir(exist_ok=True)
    libpath = build / (hashlib.sha256(src.read_bytes()).hexdigest()[:20]+'.so')
    if not libpath.exists():
        tmp=libpath.with_suffix('.'+str(os.getpid())+'.tmp')
        subprocess.run([os.getenv("CXX","c++"), "-std=c++17","-O3","-shared","-fPIC",str(src),"-o",str(tmp)], check=True)
        os.replace(tmp,libpath)
    so=c.CDLL(str(libpath))
    so.create_policy.restype=c.c_void_p
    so.tick.argtypes=[c.c_void_p]*3
    so.tick.restype=None
    so.destroy_policy.argtypes=[c.c_void_p]
    so.destroy_policy.restype=None
    return so

def design(seed,group='course'):
    rng=np.random.default_rng(seed)
    u=rng.uniform
    side=rng.choice([-1.,1.],3)
    bumps=u(.0,.032,N)
    bumps[:2]=bumps[-4:]=0.
    cfg=dict(seed=int(seed),group=group,y=u(-.04,.04),yaw=u(-.045,.045),
        q=rng.normal(0,.012,12).tolist(),mu=u(.65,1.0),
        heights=(bumps if group not in ['flat','impact'] else 0*bumps).tolist(),
        sides=side.tolist(), mass=u(3.6,4.8,3).tolist(), angle=u(.82,.98,3).tolist(),
        lead=u(.29,.39,3).tolist(), active=group not in ['flat','tiles'])
    if group=='stock':
        cfg['mu']=.40
    if group=='stress':
        cfg.update(mu=u(.50,.95), lag=int(rng.integers(1,3)), payload=u(.0,1.2),
                   bias=u(-.025,.025), damping=u(.1,2.0))
    return cfg

def scene(cfg,visual=False):
    alt=cfg['group'] in ['unitree','stock','stress']
    root=ET.parse(ROOT/('unitree/go2.xml' if alt else 'model/go2.xml')).getroot()
    if alt:
        root.remove(root.find('sensor'))
        root.find('worldbody/body').set('name','base')
        act=root.find('actuator')
        act[:]=sorted(act,key=lambda a:LEGS.index(a.get('name')[:2]))
    root.remove(root.find('keyframe'))
    root.find('compiler').set('meshdir',str(ROOT/'model/assets'))
    root.find('option').set('timestep',str(DT))
    wb=root.find('worldbody')
    if not visual:
        for b in wb.iter('body'):
            for g in b.findall('geom'):
                if g.get('class')=='visual': b.remove(g)
        root.remove(root.find('asset'))
    foot=root.find('.//default[@class="foot"]/geom')
    foot.set('friction',f"{cfg['mu']} 0.02 0.01")
    if cfg['group']=='stress':
        inertia=wb.find('body/inertial')
        inertia.set('mass',str(float(inertia.get('mass'))+cfg['payload']))
        root.find('.//default[@class="go2"]/joint').set('damping',str(cfg['damping']))
    for i,n in enumerate(LEGS):
        ET.SubElement(wb.find(f'.//body[@name="{n}_calf"]'),'site',
                      name=n+'_sole',size='.027',pos='-.002 0 -.213',rgba='0 0 0 0')
    def box(name,x,h,hx):
        ET.SubElement(wb,'geom',type='box',name=name,pos=f'{x} 0 {h-.11}',size=f'{hx} .74 .11',rgba='.34 .4 .5 1')
    box("start",-1,0,1)
    for i,h in enumerate(cfg['heights']): box(f'slab{i}',(i+.5)*WIDTH,h,WIDTH/2)
    box('beyond',N*WIDTH+1,0,1)
    for i,x in enumerate(STATIONS):
        sign=cfg['sides'][i]
        b=ET.SubElement(wb,'body',name=f'hammer{i}',pos=f'{x} {sign*.34} {LENGTH+.295}')
        ET.SubElement(b,'joint',name=f'axis{i}',type='hinge',axis='1 0 0',damping='.35')
        ET.SubElement(b,'geom',type='sphere',name=f'bob{i}',size=str(RADIUS),pos=f'0 0 {-LENGTH}',
             mass=str(cfg['mass'][i]),rgba='.96 .23 .08 1',condim='3',friction='.45',solref='.016 1')
        ET.SubElement(b,'geom',type='capsule',fromto=f'0 0 0 0 0 {-LENGTH}',size='.009',
                      mass='.08',rgba='.4 .4 .4 1')
    sens=ET.SubElement(root,'sensor')
    ET.SubElement(sens,'framequat',objtype='site',objname='imu')
    ET.SubElement(sens,'gyro',site='imu')
    ET.SubElement(sens,'accelerometer',site='imu')
    for what in ['jointpos','jointvel']:
        for motor in root.find('actuator'): ET.SubElement(sens,what,joint=motor.get('joint'))
    for n in LEGS: ET.SubElement(sens,'touch',site=n+'_sole')
    return mj.MjModel.from_xml_string(ET.tostring(root,encoding='unicode'))

def reset(m,cfg):
    d=mj.MjData(m)
    d.qpos[:7]=[0,cfg['y'],.32,math.cos(cfg['yaw']/2),0,0,math.sin(cfg['yaw']/2)]
    d.qpos[7:19]=np.tile([.075,.81,-1.62,-.075,.81,-1.62],2)+cfg['q']
    d.qpos[19:]=np.multiply(cfg['sides'],cfg['angle'])
    mj.mj_forward(m,d)
    return d

def run(seed,policy='policy.cpp',group='course',record=False,debug=0):
    cfg=design(seed,group)
    m=scene(cfg)
    d=reset(m,cfg)
    lib=compile_policy(policy)
    ptr=lib.create_policy()
    obs=d.sensordata
    sens=obs.ctypes.data
    stress=group=='stress'
    if stress:
        rng=np.random.default_rng(seed+817521)
        noise=rng.normal(size=(LIMIT,38))*np.r_[np.zeros(4),[.025]*3,[.12]*3,
                                                [.002]*12,[.04]*12,[2.5]*4]
        yaw_error=cfg['bias']+rng.normal(0,.001,LIMIT)
        cs,sn=np.cos(yaw_error/2),np.sin(yaw_error/2)
        lag=cfg['lag']
        buf=np.zeros((lag,12))
        sensed=np.zeros(38)
        sent=np.zeros(12)
        measured=sensed.ctypes.data
        command=sent.ctypes.data
    action=d.ctrl.ctypes.data
    hammer=m.body("hammer0").id
    base=m.body('base').id
    bobs=[m.geom(f'bob{i}').id for i in range(3)]
    bodies=m.geom_bodyid
    vec=np.zeros(6)
    impulse=[0.,0.,0.]
    first=[-1.,-1.,-1.]
    gates=[x-a if cfg['active'] else 1000 for x,a in zip(STATIONS,cfg['lead'])]
    release=[-1.,-1.,-1.]
    q=d.qpos
    vel=d.qvel
    trace=[]
    mincos=1.
    maxy=0.
    failed=''
    # Latch torque exactly cancels gravity at rest. No forcing after release.
    hold=d.qfrc_bias[-3:].copy()
    d.qfrc_applied[-3:]=hold
    nxt=0
    for k in range(LIMIT):
        if nxt<3 and q[0]>=gates[nxt]:
            release[nxt]=k*DT
            d.qfrc_applied[-3+nxt]=0
            nxt+=1
        mj.mj_step1(m,d)
        if stress:
            np.add(obs,noise[k],out=sensed)
            w,x,y,z=obs[:4]
            a,b=cs[k],sn[k]
            sensed[:4]=[a*w-b*z,a*x-b*y,a*y+b*x,a*z+b*w]
            lib.tick(ptr,measured,command)
            d.ctrl[:]=buf[k%lag]
            buf[k%lag]=sent
        else:
            lib.tick(ptr,sens,action)
        if record: packet=(sensed if stress else obs).copy()
        mj.mj_step2(m,d)
        if debug and k%debug==0:
            print(f'{d.time:5.2f}',np.round(np.r_[q[:3],q[4:7]*114.59,vel[:3],d.sensordata[34:38]],2),np.round(impulse,2))
        collisions=d.contact.geom
        for j in range(d.ncon):
            g1,g2=collisions[j]
            a,b=bodies[g1],bodies[g2]
            if a==0 and b==base or b==0 and a==base: failed='body'
            if a>=hammer and 0<b<hammer or b>=hammer and 0<a<hammer:
                i=max(a,b)-hammer
                if g1==bobs[i] or g2==bobs[i]:
                    mj.mj_contactForce(m,d,j,vec)
                    impulse[i]+=max(0,vec[0])*DT
                    if first[i]<0: first[i]=float(d.time)
        tiltcos=1-2*(q[4]**2+q[5]**2)
        mincos=min(mincos,tiltcos)
        maxy=max(maxy,abs(q[1]))
        if record: trace.append(np.concatenate(([d.time],q,vel,packet,d.ctrl,impulse)))
        if not math.isfinite(q[0]+q[1]+q[2]+tiltcos) or abs(d.time-(k+1)*DT)>1e-6: failed='numerical'
        if q[2]<.16: failed=failed or 'low'
        if tiltcos<.5735764363510462: failed=failed or 'tilt'
        if maxy>.60: failed=failed or 'lane'
        if failed or q[0]>=FINISH: break
    lib.destroy_policy(ptr)
    if not failed:
        if q[0]<FINISH: failed='timeout'
        elif abs(q[1])>.30: failed='finish'
        elif cfg['active'] and min(impulse)<.5: failed='miss'
    result=dict(seed=int(seed),group=group,policy=Path(policy).stem,ok=int(not failed),reason=failed or 'pass',
        time=float(d.time),x=float(q[0]),y=float(q[1]),peak_offset=float(maxy),tilt=math.degrees(math.acos(mincos)),
        **{f'J{i+1}':float(v) for i,v in enumerate(impulse)},**{f't{i+1}':v for i,v in enumerate(first)},
        **{f'release{i+1}':v for i,v in enumerate(release)})
    return result,np.array(trace)

if __name__=='__main__':
    print(run(int(sys.argv[1]),group=sys.argv[2],debug=int(sys.argv[3]) if len(sys.argv)>3 else 100)[0])
