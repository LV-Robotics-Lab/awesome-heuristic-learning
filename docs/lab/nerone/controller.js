import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {fixtures as shared} from '../nero/fixtures.js';
import {fixtures} from './fixtures.js';
import {entered,invoke} from '../calls.js';
const adapter='78c2abd409b0c7dff10aeb08e27eb933371464de986b8d062db7f01ebd6993bc';
export const source='https://github.com/yusenthebot/GraspByCode/blob/'+fixtures.revision+'/sim/one.py';

export async function loadPolicy(signal,rule=13,python=null){
  const [py,original,shim]=await Promise.all([
    python||runtime(['numpy','scipy']),
    fixed(new URL('one.py.txt',import.meta.url),fixtures.sha,signal),
    fixed(new URL('bridge.py',import.meta.url),adapter,signal)
  ]);
  signal.throwIfAborted();
  // An opt-in, explicitly labeled ablation. Row 2 of search.csv ranks by
  // the smaller support count. All other policy statements remain identical.
  const raw=rule===2?original.replace('s=lambda n,r:min(r*r/~n)','s=lambda n,r:min(n)'):original;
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
  const {arm,spec}=sim,grip=shared.gripper;
  const scratch=new mj.MjData(arm),xyz=new mj.DoubleBuffer(27),rot=new mj.DoubleBuffer(27);
  const length=arm.nv*3,work=new Float64Array(2*length),pose=new Float64Array(12);
  const {home,bin,box,gripper}=shared;
  for(let i=0;i<arm.ngeom;i++)if(arm.geom_bodyid[i]===box)arm.geom_margin[i]=.0012;
  const args=JSON.stringify({home,bin,box,gripper,initial:Array.from(arm.qpos0),
    margin:Array.from(arm.geom_margin),bodies:Array.from(arm.geom_bodyid),range:Array.from(arm.jnt_range),
    seed:spec.seed,sigma:spec.sigma,focal:spec.focal,count:spec.objects.length});
  let stage,packets,current,events,scan,cloud;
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
    nero_cloud(v){buffer(v,'f64',p=>{cloud=p.slice()})},
    nero_image(z){
      buffer(z,'f64',p=>{scan.depth=Float32Array.from(p)});
    },
    nero_groups(g){buffer(g,'u16',p=>{scan.groups=p.slice()})},
    nero_residuals(ids,actual,expected,values,quantile,near,visible){
      const copy=(a,type='f64')=>buffer(a,type,v=>v.slice());
      scan.test={ids:copy(ids,'u32'),observed:copy(actual),predicted:copy(expected),
        residuals:copy(values),quantile,near,visible,at:scan.step};
    },
    nero_phase(name){stage=name},
    nero_report(text){Object.assign(current,JSON.parse(text))},
    nero_begin(view,text){
      // Score-only identity. No target ID, score or mask is returned to Python.
      const info=JSON.parse(text);
      buffer(view,'u32',indices=>{
        const counts=new Uint32Array(spec.objects.length+1);
        for(const i of indices)counts[packets[i]]++;
        counts[0]=0;
        const best=Math.max(...counts);
        // The native vote uses randomly permuted label IDs. In a tie only,
        // take the smallest winning ID. Never send it back to the policy.
        const lut=info.audit_order;
        delete info.audit_order;
        let index=-1;
        for(let i=0;i<lut.length;i++){
          if(counts[i+1]===best&&(index<0||lut[i]<lut[index]))index=i;
        }
        if(!best)throw Error('Proposal missed every object');
        current={...info,index,name:spec.objects[index].name,pixels:indices.length,
          coverage:Number((best/indices.length).toFixed(4)),start:sim.step*.001};
        events.push(current);
      });
    },
    nero_end(){current.end=sim.step*.001;current=null}
  };
  Object.assign(globalThis,hooks);
  function reset(){
    sim.reset();stage='settle';events=[];packets=current=scan=cloud=null;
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
    get current(){return current},get scan(){return scan},get cloud(){return cloud}};
}
