import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';
import {entered} from '../calls.js';

export const source='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+fixtures.source+'/five/controller.py';
const geraldSource='https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/push/pose_src.py';
const poseDigest='fd4e5d7773272c7966ea6fe8941c467950ff2a15e50e161aba463f97b3f42da1';
const adapter='790d4cce6488f58fef8f7dbed26a6cabd0605697f90e4246fee64b8e100612b6';
export async function controller(signal,policy='shuai'){
  const gerald=policy==='gerald';
  const file=gerald?'pose_src.py.txt':'controller.py.txt';
  const [py,raw,bridge]=await Promise.all([
    runtime(['numpy','scipy']),
    fixed(new URL(file,import.meta.url),gerald?poseDigest:fixtures.policy,signal),
    fixed(new URL('bridge.py',import.meta.url),adapter,signal)
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/controller.py',raw);
  globalThis.kori_enter=entered;
  py.runPython(bridge);
  const begin=py.globals.get('begin'),command=py.globals.get('command');
  return {raw,begin,command,gerald,source:gerald?geraldSource:source,destroy(){begin.destroy();command.destroy();delete globalThis.kori_enter}};
}

export function bind(mj,sim,code,task){
  const {model:m,data:d,bodies,sites}=sim;
  const scratch=new mj.MjData(m),xyz=new mj.DoubleBuffer(m.nv*3),rot=new mj.DoubleBuffer(m.nv*3);
  const work=new Float64Array(6*m.nv),link=new Float64Array(12);
  globalThis.kori_kin=(...qpos)=>{
    scratch.qpos.set(qpos);
    mj.mj_kinematics(m,scratch);
  };
  globalThis.kori_link=id=>{
    link.set(scratch.xpos.subarray(id*3,id*3+3));
    link.set(scratch.xmat.subarray(id*9,id*9+9),3);
    return link;
  };
  globalThis.kori_com=()=>mj.mj_comPos(m,scratch);
  globalThis.kori_jac=(id,x,y,z)=>{
    // Output arguments must refer to the 4.2 WASM heap.
    mj.mj_jac(m,scratch,xyz,rot,Float64Array.of(x,y,z),id);
    work.set(xyz.GetView());work.set(rot.GetView(),3*m.nv);
    return work;
  };
  const observe={jepa:[...'JEPA'],pen:['pen','red','cup','Lbase','Rbase'],
    cube:code.gerald?['cube','face']:['cube'],airpods:['case','ear','lid']}[task];
  const input=new Float64Array(16+12*(observe.length+1));
  function reset(){
    code.begin(JSON.stringify({task,bodies,sites,observe,nv:m.nv,initial:Array.from(m.qpos0),range:Array.from(m.jnt_range)}));
  }
  function read(){
    input.set(d.ctrl);
    let p=16;
    for(const key of observe){
      const b=bodies[key];
      input.set(d.xpos.subarray(3*b,3*b+3),p);
      input.set(d.xmat.subarray(9*b,9*b+9),p+3);
      p+=12;
    }
    const s=sites.R;
    input.set(d.site_xpos.subarray(3*s,3*s+3),p);
    input.set(d.site_xmat.subarray(9*s,9*s+9),p+3);
    return input;
  }
  function command(){return JSON.parse(code.command(input))}
  function dispose(){
    scratch.delete();xyz.delete();rot.delete();
    delete globalThis.kori_kin;delete globalThis.kori_link;delete globalThis.kori_com;delete globalThis.kori_jac;
  }
  return {read,command,reset,dispose};
}
