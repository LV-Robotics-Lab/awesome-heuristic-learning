"""Read/write views for the reviewed Python simulation. No camera or joint logs are input."""
from types import SimpleNamespace as NS
import numpy as np
import ink_host as host

metadata=None


class Model:
    def __init__(self,*,mass,hand_mu,table_mu,paper_mu):
        host.start(mass,hand_mu,table_mu,paper_mu)
        self.nu=23
        self.opt=NS(timestep=.002)
        for key,value in metadata.items():
            if isinstance(value,list) and key not in ('bodies','geoms','sites'):
                setattr(self,key,np.array(value))

    def body(self,index):
        names=metadata['bodies']
        if isinstance(index,str):index=names.index(index)
        return NS(id=index,name=names[index],jntadr=self.body_jntadr[index:index+1])
    def geom(self,name):
        return NS(id=metadata['geoms'].index(name))
    def site(self,name):
        return NS(id=metadata['sites'].index(name))


class Contacts:
    def __init__(self,raw):
        self.rows=raw.reshape(-1,11)
        self.positions=[NS(pos=r[2:5]) for r in self.rows]
        self.geom=()
    def __getitem__(self,i):
        return self.positions[i]
    def refresh(self,n):
        self.geom=self.rows[:n,:2].astype(np.int32)


class MjData:
    def __init__(self,m):
        self._pen=m.body("pen").id
        self._tip=m.site("pen_tip").id
        self.buf=b=np.zeros(205+11*160,dtype=float)
        self.qpos=b[:30]
        self.qvel=b[30:59]
        self.ctrl=b[59:82]
        b[82:96]=m.actuator_forcerange[:7].ravel()
        self.qfrc_bias=b[96:119]
        self.qfrc_actuator=b[119:142]
        self.xpos=np.zeros((len(metadata['bodies']),3))
        self.xmat=np.zeros((len(metadata['bodies']),9))
        self.site_xpos=np.zeros((len(metadata['sites']),3))
        self.cam_xpos=b[157:166].reshape(3,3)
        self.cam_xmat=b[166:193].reshape(3,9)
        self.time=0.
        self.warning=NS(number=b[203:204])
        self.contact=Contacts(b[205:])

    def sync(self,m,op):
        b=self.buf
        if op==2:b[82:96]=m.actuator_forcerange[:7].ravel()
        b[202]=self.time
        host.step(b,op)
        self.xpos[self._pen]=b[142:145]
        self.xmat[self._pen]=b[145:154]
        self.site_xpos[self._tip]=b[154:157]
        self.time=float(b[202])
        self.contact.refresh(int(b[204]))


def mj_resetDataKeyframe(m,d,key):
    assert key==0
    d.sync(m,0)
def mj_forward(m,d):
    d.sync(m,1)
def mj_step(m,d):
    d.sync(m,2)
def mj_ray(m,d,o,r,flags,static,excluded,ids):
    assert static and ids is None and tuple(flags)==(1,1,1,0,0,0)
    return host.ray(*(o.tolist()+r.tolist()),int(excluded))
def mj_contactForce(m,d,i,force):
    force[:]=d.contact.rows[i,5:]
def mju_rotVecQuat(out,point,quat):
    parts=point.tolist()+quat.tolist()
    out[:]=[host.rotate(*parts,i) for i in range(3)]
def mju_quatZ2Vec(out,v):
    out[:]=[host.align(*v.tolist(),i) for i in range(4)]
