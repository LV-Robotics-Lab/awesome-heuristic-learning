"""MuJoCo 3.13.0 calls used by G1 Code as Policy. Python 3.14 browser port."""
from types import SimpleNamespace as Obj
import weakref

import numpy as np
import nav_abi as abi

__version__ = "3.13.0"
mjtGeom = Obj(mjGEOM_BOX=6, mjGEOM_SPHERE=2)
mjtObj = Obj(mjOBJ_BODY=1, mjOBJ_GEOM=5)
mjtWarning = Obj(mjWARN_BADQACC=5, mjWARN_BADQPOS=3, mjWARN_BADQVEL=4)
_states = weakref.WeakValueDictionary()


def ptr(a, n, dtype=float):
    if a.dtype != dtype or a.size != n or not a.flags.c_contiguous:
        raise ValueError((a.shape, a.dtype, n, dtype))
    return a.ctypes.data


def layout(owner, fields, extra=0):
    n = sum(size for _, size in fields)
    owner._buf = np.empty(n+extra)
    owner._address = owner._buf.ctypes.data
    i = 0
    for (name, width), size in fields:
        view = owner._buf[i:i+size]
        setattr(owner, name, view.reshape(-1,width) if width else view)
        i += size
    return i


def install(cfg, scene):
    global _cfg, _defaults, _scene
    if _states:
        raise RuntimeError('Unreleased dynamic states')
    _cfg, _scene = cfg, scene
    _defaults = np.empty(len(cfg['geom'])*15+cfg['nbvh']*6)
    abi.fields(_defaults.ctypes.data, _defaults.size)


class MjModel:
    nq, nv, nu, nbody, njnt = 36, 35, 29, 31, 30

    def __init__(self):
        self.ngeom = n = len(_cfg['geom'])
        self.opt = Obj(timestep=.005)
        for key, data in _cfg['arrays'].items():
            setattr(self,key,np.array(data))
        layout(self,[(('geom_pos',3),3*n), (('geom_size',3),3*n), (('geom_aabb',6),6*n),
                     (('geom_rbound',0),n), (('bvh_aabb',6),6*_cfg['nbvh']),
                     (('geom_contype',0),n), (('geom_conaffinity',0),n)])
        self._buf[:] = _defaults

    def __copy__(self):
        copy = MjModel()
        copy._buf[:] = self._buf
        return copy

    def body(self, i):
        names = _cfg['body']
        idx = names.index(i) if isinstance(i,str) else int(i)
        return Obj(id=idx, name=names[idx])

    def geom(self, i):
        names = _cfg['geom']
        idx = names.index(i) if isinstance(i,str) else int(i)
        return Obj(id=idx, name=names[idx])


def build_model(comp, robot_dir, boxes=(), friction=None, body='deploy'):
    from g1nav.plant import flow_boxes, load_component
    if (body!='deploy' or friction is not None or comp!=load_component()
            or flow_boxes(boxes)!=flow_boxes(_scene['boxes'])):
        raise ValueError('No matching compiled model')
    return MjModel()


def mj_name2id(m, kind, name):
    return {1: m.body, 5: m.geom}[kind](name).id


class Contacts:
    def __init__(self, records):
        self._raw = records
        self.geom = records[:, :2].astype(np.int32)

    def __len__(self):
        return len(self._raw)

    def __getitem__(self, i):
        pair = self.geom[i]
        row = self._raw[i]
        return Obj(geom=pair, geom1=int(pair[0]), geom2=int(pair[1]), pos=row[2:5],frame=row[5:])


class MjData:
    def __init__(self, model):
        self.model = model
        self._off = layout(self,[
            (('qpos',0),36), (('qvel',0),35), (('ctrl',0),29),
            (('qfrc_bias',0),35), (('xpos',3),93), (('xmat',9),279),
            (('geom_xpos',3),3*model.ngeom), (('subtree_com',3),93),
            (('subtree_linvel',3),93), (('subtree_angmom',3),93),
            (('_warnings',0),3), (('_contacts',0),1)
        ], 4096*14)
        self._vec = self._address
        self._address = abi.data(model._address)
        _states[self._address] = self
        self._release = weakref.finalize(self, abi.release, self._address)
        _op(-1,model,self)

    @property
    def warning(self):
        return [None]*3 + [Obj(number=i) for i in self._warnings]

    @property
    def ncon(self):
        return int(self._contacts[0])

    @property
    def contact(self):
        if self._ct is None:
            self._ct = Contacts(self._buf[self._off:self._off+self.ncon*14].reshape(-1,14))
        return self._ct


def _op(k,m,d):
    n = abi.op(k,m._address,d._address,d._vec,d._buf.size)
    if n != d._off+14*d.ncon:
        raise RuntimeError('MuJoCo contact layout')
    d._ct = None


def mj_resetData(m,d): _op(0,m,d)
def mj_kinematics(m,d): _op(1,m,d)
def mj_forward(m,d): _op(2,m,d)
def mj_step(m,d): _op(3,m,d)
def mj_fwdPosition(m,d): _op(4,m,d)
def mj_fwdVelocity(m,d): _op(5,m,d)
def mj_subtreeVel(m,d): _op(6,m,d)


def mj_fullM(m,d,dst):
    abi.mat(m._address,d._address,ptr(dst,35*35))


def mj_contactForce(m,d,i,dst):
    abi.contact(m._address,d._address,int(i),ptr(dst,6))


def _jac(m,d,x,r,p,b,dot):
    abi.jac(m._address,d._address,ptr(p,3),int(b),
            ptr(x,105) if x is not None else 0,ptr(r,105) if r is not None else 0,dot)


def mj_jac(m,d,x,r,p,b):
    _jac(m,d,x,r,p,b,0)


def mj_jacDot(m,d,x,r,p,b):
    _jac(m,d,x,r,p,b,1)


def mj_multiRay(m,d,point,rays,group,fixed,exclude,ids,dist,normals,n,cutoff):
    if normals is not None:
        raise ValueError('Normal output not requested by this release')
    abi.ray(m._address,d._address,ptr(point,3),ptr(rays,3*n),ptr(group,6,np.uint8),
            int(fixed),int(exclude),ptr(ids,n,np.int32),ptr(dist,n),n,float(cutoff))


def mju_quat2Mat(dst,q):
    abi.quat(0,ptr(dst,9),ptr(q,4),0,0)


def mju_mulQuat(dst,q,r):
    abi.quat(1,ptr(dst,4),ptr(q,4),ptr(r,4),0)


def mju_quatIntegrate(q,w,scale):
    abi.quat(2,ptr(q,4),ptr(q,4),ptr(w,3),float(scale))


def cost(m,q,v,p,u,o,n,t):
    abi.cost(m,ptr(q,36),ptr(v,35),ptr(p,58),ptr(u,n*t*29),ptr(o,n),n,t)


def simulate(m,d,p,u,o,n,t):
    return abi.simulate(m,d,_states[d]._vec,ptr(p,58),ptr(u,n*t*29),ptr(o,n*t*36),n,t)


def bind():
    from g1nav import plant, robot
    plant.build_model = build_model
    robot.robot_dir = lambda: '/g1'
    from g1nav.hl_nav import forecast
    from g1nav.motion.skills import preview
    forecast.kernel = lambda: cost
    preview.kernel = lambda: simulate
