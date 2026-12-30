"""Emit the scalar parts of the published Ant-v5 and Pusher-v5 policies."""
import ast
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs/lab/envpool'
HEADER = """// EnvPool 1.4.0. Copyright 2026 Garena Online Private Limited. Apache-2.0.
// Generated from the packaged Python by tools/envpool/translate.py.
import {invoke} from '../calls.js';
const {abs,max,min,sqrt}=Math;
const clip=(x,lo,hi)=>invoke('clip',()=>max(lo,min(hi,x)));
const log=(line,...v)=>({line,value:v.map(x=>x.toFixed(4)).join(', ')});
"""
# The solver is single-environment. Split the vector observations and
# inline the original per-row, element-wise arithmetic without contraction.
START = {
    'trot': """
export function* trot({qpos:q,qvel:v},step,{phase_sin:sin,tilt_angle:atan2,sat}){
  const [height,w,x,y,z,h1,k1,h2,k2,h3,k3,h4,k4]=q.subarray(2);
  const [vx,vy,vz,wx,wy,wz,dh1,dk1,dh2,dk2,dh3,dk3,dh4,dk4]=v;
  yield log(0,height,vx,vy,vz);
""",
    'pusher': """
// In the pinned MJCF the tips_arm, object and goal bodies have IDs 10–12.
export const points=d=>d.xpos.subarray(30,39);
export function* pusher(d,step,{phase_sin:sin,phase_cos:cos,tilt_angle:atan2,gap_length:hypot,bend_angle:acos}){
  const [tx,ty,tz,px,py,pz,gx,gy]=invoke('points',()=>points(d));
  yield log(0,tx,ty,px,py,gx,gy);
  const dx=gx-px,dy=gy-py,rx=px-tx,ry=py-ty,rz=pz-tz;
""",
}
END = {
    'trot': """  const compression=max(0,0.43-height-0.022*vz);
  const cap=clip(0.72+0.034*vx-2*compression,0.48,1);
  yield log(6,cap);
  const action=torque.map(sat);
  for(const i of [2,3,6,7])action[i]=clip(action[i],-cap,cap);
  return action;
}
""",
    'pusher': """  const group=[0,0,1,1,2,2,2];
  const kp=[2.508+push*1.773,0.9888+push*0.2698,0.2792-push*0.003313];
  const kd=[0.9282+push*0.8385,0.2836-push*0.01728,0.02664+push*0.03065];
  yield log(6,...kp,...kd);
  return target.map((angle,i)=>{
    const g=group[i];
    return clip(kp[g]*(angle-d.qpos[i])-kd[g]*d.qvel[i],-2,2);
  });
}
""",
}
MARKERS = {
    'trot': {'lean':'yaw,bank,lean', 'back':'load,skew,front,back', 'drift':'stride,sweep,drift',
             'balance':'push,lift,turn,balance', 'torque':'...torque'},
    'pusher': {'move':'gap,heading,push', 'swivel':'x,y,z,swivel', 'bend':'disc,reach,bend',
               'hand':'lift,pan,elbow,hand', 'target':'...target'}
}

def emit(key):
    source=(OUT/(key+'.py.txt')).read_text()
    cls=ast.parse(source).body[0]
    code=next(f for f in cls.body if getattr(f,'name','')=='__call__').body
    out=START[key]
    seen=set()
    # Reject any new statement type if these two programs change upstream.
    active=False
    first,last=('along','torque') if key=='trot' else ('gap','target')
    markers=MARKERS[key]
    for index,stmt in enumerate(code):
        if not active:
            if not isinstance(stmt,ast.Assign) or ast.unparse(stmt.targets[0])!=first:
                continue
            active=True
        aug=isinstance(stmt,ast.AugAssign)
        assert aug or isinstance(stmt,ast.Assign)
        name=ast.unparse(stmt.target if aug else stmt.targets[0])
        if key=='pusher' and name=='(rx, ry, rz)':
            continue
        val=ast.unparse(stmt.value)
        for k,v in [('np.maximum','max'),('np.minimum','min'),('np.arctan2','atan2'),('np.arccos','acos'),
                    ('np.',''),('puck[:, 0]','px'),('puck[:, 1]','py')]:
            val=val.replace(k,v)
        if name.startswith('('):
            name='['+name[1:-1]+']'
            val='['+val[1:-1]+']'
        if name==last:
            assert val.startswith('column_stack((') and val.endswith('))')
            val='['+val[len('column_stack(('):-2]+']'
        assert ':' not in val and 'np.' not in val
        prefix='' if name in seen else 'let '
        op=({ast.Add:'+=',ast.Sub:'-='}[type(stmt.op)] if aug else '=')
        out+=f'  {prefix}{name} {op} {val};\n'
        seen.add(name)
        if name in markers and not (
            isinstance(code[index+1],ast.AugAssign) and ast.unparse(code[index+1].target)==name
        ):
            out+=f'  yield log({list(markers).index(name)+1},{markers[name]});\n'
        if name==last:
            break
    assert last in seen and out.count('yield log(')==6
    return out+END[key]

def build(write=False):
    result=HEADER+emit('pusher')+emit('trot')
    dest=OUT/'articulated.js'
    if write:
        dest.write_text(result)
    else:
        assert result==dest.read_text()

if __name__=='__main__':
    import sys
    build('--write' in sys.argv)
