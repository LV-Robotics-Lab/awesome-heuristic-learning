"""Select the phase for a catch from one noisy pose via short open-loop forecasts."""
from pathlib import Path
from functools import lru_cache
from runpy import run_path
import math
import numpy as np
import mujoco as mj

ROOT=Path(__file__).resolve().parent
@lru_cache(None)
def plant():
    with np.load(ROOT/'upstream/scene.npz') as a:
        m=mj.MjModel.from_binary_path('hand.mjb',{'hand.mjb':a['mjb'].tobytes()})
        b=a['dynamic']
        return m,mj.MjData(m),b,a['static']-b,float(a['speed'].item())

def infer(eye):
    m,d,*_=plant()
    mj.mj_resetData(m,d)
    d.qpos[:22]=0.
    mj.mj_forward(m,d)
    R=d.xmat[1].reshape(3,3)
    xyz=d.xpos[1]+R@(np.arctanh(np.array(eye[:3])*4)/4)
    v=R@eye[3:]
    bounds=np.array([.015,.015,.15])
    center=np.array([-.1,0,.5])
    err=np.array([.008,.008,.008])
    low=np.maximum(-bounds,xyz-center-err)
    high=np.minimum(bounds,xyz-center+err)
    est=center+(low+high)/2
    return *est, math.atan2(v[1],v[0]), np.clip(math.asin(v[2]),-.17,.17)

def test(guess,actions,n=52):
    m,d,b,diff,speed=plant()
    x,y,z,yaw,pitch=guess
    mj.mj_resetData(m,d)
    d.qpos[:22]=0.
    d.qpos[22:25]=x,y,z
    v,u=math.sin(yaw/2),math.cos(yaw/2)
    h,k=math.sin(-pitch/2),math.cos(-pitch/2)
    d.qpos[25:]=(u*k,-v*h,u*h,v*k)
    m.dof_frictionloss[:22]=b+diff
    mj.mj_forward(m,d)
    a=math.cos(yaw)
    c=math.sin(yaw)
    total=0.
    for cmd in actions[:n]:
        d.ctrl[::2]=cmd
        for _ in range(4):
            m.dof_frictionloss[:22]=b+diff*np.exp(-((d.qvel[:22]/speed)**2))
            mj.mj_step(m,d)
        if d.qpos[24] < .10:return False
        w,x,y,z=d.qpos[25:]
        u,v=1-2*(y*y+z*z),2*(x*y+w*z)
        total+=a*v-c*u
        a,c=u,v
    return total<-1.27 and abs(d.qpos[23])<.045 and abs(d.qpos[22]+.105)<.047 and d.qpos[24]>.113


def actions(eye):
    _,l=run_path(str(ROOT/'upstream/365b.py'))['play'](eye)
    a=np.array(l)
    for phase in (0,2,-2,4,-4):
        yield np.tile(np.roll(a,-phase,axis=0),(2,1))
    h=round(50*math.sqrt(2*(infer(eye)[2]-.155)/9.81))
    for lag in (-1,1,-3,3):
        k=h+lag
        yield np.vstack((a[:h-4],np.repeat(a[k:k+1],8,axis=0),
                         np.tile(np.roll(a,-k,axis=0),(2,1))))
    for scale in (.78,1.16):
        p=np.tile(a,(2,1))
        p[:19]*=scale
        yield p

def possibilities(eye):
    c=np.array(infer(eye))
    out=[c]
    lo=np.array([-.115,-.015,.35,-10.,-.175])
    hi=np.array([-.085,.015,.65,10.,.175])
    for shift in ((.005,.004,.003,.009,-.007),(.004,-.005,-.003,.007,.012),
                  (0,0,.004,-.015,.018)):
        for sign in (1,-1):
            out.append(np.clip(c+sign*np.array(shift),lo,hi))
    return out

def choose(eye):
    cases=possibilities(eye)
    best=len(cases)+1
    which=0
    count=0
    for idx,a in enumerate(actions(eye)):
        misses=0
        for g in cases:
            count+=1
            misses+=not test(g,a)
            if misses>=best:break
        if misses<best:
            which=idx
            best=misses
        if best==0:break
    return which,count

def play(eye):
    a=list(actions(eye))[choose(eye)[0]]
    return a[:30].tolist(),a[30:78].tolist()
