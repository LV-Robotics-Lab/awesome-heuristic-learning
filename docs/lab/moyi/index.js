// The controller runs unchanged in Pyodide. Only the initial scenes are stored.
import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {file,piper,fromTemplate} from '../copula/starts.js';
import {createTask} from '../copula/index.js';
import {entered} from '../calls.js';
import {describe} from './notes.js';

const read=bytes=>new TextDecoder().decode(bytes);
const get=(name,key,signal,zip)=>file('../moyi/'+name,key,signal,zip).then(read);
const digest='76a49be7a674b11a065bcfd1394f74a3427b72d1d41c5c962f8343a0f86e6285';
const source='https://github.com/moyi-dong/jepa-2985/blob/'+manifest.commit+'/sim/policy.py';

export async function controller(signal){
  const [py,raw,bridge]=await Promise.all([runtime(),
    get('policy.py.txt',manifest.files.source,signal),get('bridge.py',digest,signal)]);
  signal?.throwIfAborted();
  py.FS.writeFile('/policy.py',raw);
  py.runPython(bridge);
  const reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent({name,bases,goals},keys){
    const home=JSON.parse(reset(JSON.stringify([name,bases,goals])));
    const n=goals.length,inputs=new Float64Array(32+12*n);
    return {
      home,phase:'start',i:0,path:[],at:null,change:null,reason:null,
      detail(){return {moyi:{target:this.target,segment:this.segment,path:this.path,at:this.at,change:this.change,reason:this.reason}}},
      *step(q,v,p,R){
        inputs.set(q.subarray(0,16));inputs.set(v.subarray(0,16),16);
        for(let i=0;i<n;i++){
          inputs.set(p[i],32+3*i);inputs.set(R[i],32+3*n+9*i);
        }
        // CPython records one actual invocation. Dispatch in order with physics
        // stopped at the identical input state until d.ctrl is written.
        const [events,path,ctrl,segment]=JSON.parse(tick(inputs));
        for(const [key,line,value,calls,phase,i,end,target]of events){
          if(!Number.isInteger(keys[key]))throw Error('Unmapped Python event '+key+' at '+line);
          this.phase=phase;this.i=i;
          this.at={line};this.path=path.slice(0,end);
          for(const name of calls)entered(name);
          if(key==='move'||key==='wait'||key==='done')this.segment=segment;
          if(key==='detect')this.change=value;
          if(key==='queue'){this.reason=value;this.target=target}
          yield {line:keys[key],value};
        }
        this.at=null;this.path=path;
        return ctrl;
      }
    };
  }
  return {raw,source,agent,destroy(){reset.destroy();tick.destroy()}};
}

export async function workcell({task='disturb',layout=1,shifted=false},signal){
  const i=layout-1,seed=manifest.seeds[task]?.[i];
  if(!Number.isSafeInteger(seed))throw Error('Unknown JEPA start');
  const spec=JSON.parse(await get(task+'.bin',manifest.files[task],signal,true));
  const scene=fromTemplate(spec,task,seed,i,'2985',null,shifted);
  return {...scene,split:shifted?'shifted':'standard',hinged:task==='pods'};
}
export function simulation(mj,t,scene,policy,arms){
  scene.agent=policy.agent;
  const ui=describe(scene,t);
  const runner=createTask(mj,t,scene,{raw:policy.raw,source:policy.source},arms,ui);
  const target=scene.task;
  runner.checkpoint=()=>{
    const a=runner.detail();
    if(target==='disturb')return !!a.moyi.reason;
    if(target==='pods')return a.lidContact;
    if(target==='cube')return a.phase==='turn';
    return a.picked[0]>0;
  };
  return runner;
}
export async function load({mj,zh=false,signal,options={}}){
  const [policy,scene,arms]=await Promise.all([controller(signal),workcell(options,signal),piper(signal)]);
  signal?.throwIfAborted();
  const runner=simulation(mj,(en,cn)=>zh?cn:en,scene,policy,arms);
  const drop=runner.destroy;
  runner.destroy=()=>{drop();policy.destroy()};
  return runner;
}
