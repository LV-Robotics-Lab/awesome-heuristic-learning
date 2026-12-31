// Two published Python policies in independent sessions, one shared plant.
// The same letters, collision masks, termination checks and 2 ms timestep
// are used by the existing Copula Lab viewer. See LICENSE and NOTICE.md.
import manifest from './manifest.js';
import {file,fromTemplate,piper} from '../starts.js?v=push1';
import {createTask} from '../index.js';
import {Trial} from '../trial.js?v=push1';
import {entered} from '../../calls.js';
import {runtime} from '../../jepa2265/source.js';
import {description} from './notes.js';

const root='https://github.com/Richardafcs/control-challenges/blob/'+manifest.commit+'/jepa-4plus1/';
const revs=['richard-base','richard'];
const read=async (name,hash,signal,gz=false)=>new TextDecoder('utf-8',{fatal:true}).decode(await file(name,hash,signal,gz));
let layouts;
export async function workcell(options,signal){
  const {task,seed,force,flip,shifted,revision}=options;
  const group=force?'double':task;
  const at=manifest.seeds[group]?.indexOf(seed);
  if(typeof seed!=='string'||!(at>=0)||!revs.includes(revision)||task==='double'||
    (force&&(task!=='disturb'||force!==2||shifted))||(!force&&flip))throw Error('Invalid Richardafcs start');
  if(!layouts)layouts=JSON.parse(await read('richard/draws.bin',manifest.digest,signal,true));
  const {default:base}=await import('../manifest.js');
  const spec=JSON.parse(await read(task+'.bin',base.files[task],signal,true));
  const [xyz,delta,impulse]=layouts[group][at];
  const kick=impulse?.slice();
  if(force){kick[4]*=2;kick[5]*=flip?-2:2}
  spec.rows=[[xyz,force?xyz.map(()=>[0,0]):delta,kick]];
  const scene=fromTemplate(spec,task,seed,0,revision,null,!!shifted);
  // Both development and held-out doubles need the paired camera which
  // follows the pushed free body even when it travels past the target.
  return {...scene,force,flip,split:force?'paired':shifted?'shifted':'standard',
    cohort:force&&at>=1000?'development':'test'};
}

export async function controller(signal){
  const [py,code,original,bridge]=await Promise.all([
    runtime(),read('richard/release.py.txt',manifest.release,signal),
    read('center.txt',manifest.original,signal),
    read('richard/observe.py.txt','b62cee8847e37e1956bbb103980ab8e91171ba6c7aa3dddde8e4aad96da3484d',signal)
  ]);
  signal?.throwIfAborted();
  const sources={
    richard:{raw:code,source:root+'sim/policy.py'},
    'richard-base':{raw:original,source:root+'baseline/copula.py'}
  };
  py.runPython(bridge);
  const install=py.globals.get('install');
  try{for(const key of revs)install(key,sources[key].raw)}finally{install.destroy()}
  const reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent(slot,{name,bases,goals,revision},notes){
    const n=goals.length,input=new Float64Array(32+25*n+2*Number(name==='rubiks_turn'));
    const home=JSON.parse(reset(slot,revision,JSON.stringify([name,bases,goals])));
    const moves=[];
    let at=null,queued=false;
    return {
      home,phase:'ready',n:0,i:-1,moves,
      detail(){return {richardLine:at,queuedRecovery:queued,maneuvers:moves.slice()}},
      *step(q,v,p,R){
        let off=0;
        for(const a of [q,v,...p,...R]){
          input.set(a,off);off+=a.length;
        }
        if(off!==input.length)throw Error('PiPER observation length');
        // Exactly one invocation. Python callbacks captured events in the
        // order in which they occurred. Yield them before writing controls.
        const [events,phase,i,count,ctrl]=JSON.parse(tick(slot,input));
        for(const [line,value,calls,move,item,remaining] of events){
          if(revision==='richard'&&[93,106,129,136].includes(line))queued=true;
          at=line;this.i=item;this.phase=move;this.n=remaining;
          for(const path of calls)entered(path);
          yield notes.format(line,value,move,remaining);
        }
        at=null;this.phase=phase;this.i=i;this.n=count;
        if(['recover','sweep','via','drag','flip'].includes(phase)&&!moves.includes(phase))moves.push(phase);
        return ctrl;
      }
    };
  }
  const versions={python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  return {sources,versions,agent,destroy(){reset.destroy();tick.destroy()}};
}

export function simulation(mj,t,scene,py,arms){
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  const program=py.sources[scene.revision],notes=description(scene,t,program.raw);
  const cfg={...scene,agent:input=>py.agent(0,input,notes)};
  const sim=createTask(mj,t,cfg,program,arms,notes);
  sim.richardKeys=notes.keys;
  if(scene.task==='disturb'&&scene.revision==='richard'){
    // The worker restarts the same draw on each seek. After the push, a
    // second seek waits for an actual go() call or reaches the verdict.
    const reset=sim.reset,first=sim.checkpoint;
    let recovery=false;
    sim.reset=()=>{recovery=first();reset()};
    sim.checkpoint=()=>first()&&(!recovery||sim.detail().queuedRecovery);
  }
  sim.compare=()=>revs.map(revision=>{
    // Fresh world and isolated Python instance. Never advance the paused run.
    const candidate={...scene,revision,agent:input=>py.agent(1,input,notes)};
    const other=new Trial(mj,candidate,notes);
    try{
      while(!other.result)for(const _ of other.tick()){/* no drawing in comparisons */}
      return {revision,...other.result,moves:other.agent.moves};
    }finally{other.destroy()}
  });
  return sim;
}

export async function load({mj,zh,options,signal}){
  const ids=manifest.seeds[options.force?'double':options.task];
  const seed=ids.includes(options.seed)?options.seed:options.force?(options.flip?'207118928615574724':'20007'):ids[0];
  const [scene,py,arms]=await Promise.all([workcell({...options,seed},signal),controller(signal),piper(signal)]);
  signal?.throwIfAborted();
  const runner=simulation(mj,(en,cn)=>zh?cn:en,scene,py,arms),release=runner.destroy;
  // Send just this plan's selectors at startup. Leave the six-group
  // manifest out of the initial bundle for unrelated gallery projects.
  runner.visual.copula.richLayouts=ids;
  runner.destroy=()=>{release();py.destroy()};
  return runner;
}
