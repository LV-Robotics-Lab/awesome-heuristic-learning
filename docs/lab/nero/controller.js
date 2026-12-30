import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';
import {entered,invoke} from '../calls.js';
const adapter='d75de61a1f39b1aac75c742f46445cbc87489b767fff1f214d0f491206a70d6e';
export const source='https://github.com/yusenthebot/GraspByCode/blob/'+fixtures.revision+'/sim/policy.py';

export async function loadPolicy(signal){
  const [py,raw,shim]=await Promise.all([
    runtime(['numpy','scipy']),
    fixed(new URL('policy.py.txt',import.meta.url),fixtures.sha,signal),
    fixed(new URL('bridge.py',import.meta.url),adapter,signal)
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/nero_policy.py',raw);
  py.runPython(shim);
  const start=py.globals.get('begin'),next=py.globals.get('resume');
  return {raw,start,next,destroy(){start.destroy();next.destroy()}};
}

function buffer(view,type,fn){
  const bytes=view.getBuffer(type);
  try{return fn(bytes.data)}finally{bytes.release()}
}

export function bind(mj,sim,policy){
  const {arm,spec}=sim,grip=fixtures.gripper;
  const scratch=new mj.MjData(arm),xyz=new mj.DoubleBuffer(27),rot=new mj.DoubleBuffer(27);
  const length=arm.nv*3,work=new Float64Array(2*length),pose=new Float64Array(12);
  const {home,bin,box,gripper}=fixtures;
  for(let i=0;i<arm.ngeom;i++)if(arm.geom_bodyid[i]===box)arm.geom_margin[i]=.0012;
  const args=JSON.stringify({home,bin,box,gripper,initial:Array.from(arm.qpos0),
    margin:Array.from(arm.geom_margin),bodies:Array.from(arm.geom_bodyid),range:Array.from(arm.jnt_range),
    seed:spec.seed,sigma:spec.sigma,focal:spec.focal,count:spec.objects.length});
  let stage,packets,current,events,scan;
  const hooks={
    nero_fk(...q){
      scratch.qpos.set(q);
      mj.mj_kinematics(arm,scratch);
      pose.set(scratch.xpos.subarray(grip*3,grip*3+3));
      pose.set(scratch.xmat.subarray(grip*9,grip*9+9),3);
      return pose;
    },
    nero_com(){mj.mj_comPos(arm,scratch)},
    nero_jac(id,x,y,z){
      mj.mj_jac(arm,scratch,xyz,rot,Float64Array.of(x,y,z),id);
      work.set(xyz.GetView());work.set(rot.GetView(),length);
      return work;
    },
    nero_contacts(...q){
      scratch.qpos.set(q);mj.mj_fwdPosition(arm,scratch);
      return scratch.ncon;
    },
    nero_enter:entered,
    nero_clock(){return sim.step},
    nero_tick(path,n,...q){return invoke(path,()=>invoke('mj_step',()=>sim.tick(q,n)))},
    nero_depth(path,detail){
      const result=invoke(path,()=>invoke('wrist.render',sim.sense));
      scan={detail,...sim.record};
      if(!detail)packets=sim.eye.labels.slice();
      return result;
    },
    nero_image(z){
      buffer(z,'f64',p=>{scan.depth=Float32Array.from(p)});
    },
    nero_groups(g){buffer(g,'u16',p=>{scan.groups=p.slice()})},
    nero_phase(name){stage=name},
    nero_report(text){Object.assign(current,JSON.parse(text))},
    nero_begin(view,text){
      // Score-only identity. No target ID, score or mask is returned to Python.
      const info=JSON.parse(text);
      buffer(view,'u32',indices=>{
        const counts=new Uint32Array(spec.objects.length+1);
        for(const i of indices)counts[packets[i]]++;
        counts[0]=0;
        const best=Math.max(...counts),index=counts.indexOf(best)-1;
        if(!best)throw Error('Proposal missed every object');
        current={...info,index,name:spec.objects[index].name,pixels:indices.length,
          coverage:best/indices.length,start:sim.step*.001};
        events.push(current);
      });
    },
    nero_end(){current.end=sim.step*.001;current=null}
  };
  Object.assign(globalThis,hooks);
  function reset(){
    sim.reset();stage='settle';events=[];packets=current=scan=null;
    policy.start(args);
  }
  function next(){
    const raw=policy.next();
    return raw?JSON.parse(raw):null;
  }
  function destroy(){
    scratch.delete();xyz.delete();rot.delete();
    for(const key in hooks)delete globalThis[key];
    policy.destroy();
  }
  return {next,reset,destroy,get phase(){return stage},get events(){return events},
    get current(){return current},get scan(){return scan}};
}
