import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {pinned} from '../jepa2265/simulation.js';
import {file,fromTemplate,piper} from '../copula/starts.js';
import {createTask} from '../copula/index.js';
import {entered} from '../calls.js';
import {describe,stage} from './notes.js';

const repo='hty17330658526/five-tasks-no-demos';
const source='https://github.com/'+repo+'/blob/'+manifest.commit+'/sim/policy.py';
const read=async(path,signal,zip=false)=>new TextDecoder('utf-8',{fatal:true})
  .decode(await file('../five3887/'+path,manifest.files[path],signal,zip));
const mm=(x,n=1)=>(1000*x).toFixed(n);
const xyz=a=>a.map(x=>mm(x)).join(' ')+' mm';
const lr=['L','R','L+R'];
const blocks='JEPA';

function value(key,a,t,phase){
  switch(key){
    case 'sense':return '#'+(a[0]+1)+' · '+xyz(a[1]);
    case 'arm':return '#'+(a[0]+1)+' → '+lr[a[1]]+' · '+a[2].toFixed(3)+' rad';
    case 'pick':return xyz(a.slice(0,2))+' · '+a[2].toFixed(2)+' rad';
    case 'solve':return a.map(x=>x.toFixed(2)).join(' ');
    case 'drift':return blocks[a[0]]+(a[1]?' > 3 mm':' ≤ 3 mm');
    case 'scan':return blocks[a[0]]||t('All placed','全部归位');
    case 'correct':return xyz(a);
    case 'shift':return mm(a[0],2)+' → '+mm(a[1],2)+' mm';
    case 'segment':return lr[a[0]]+' · '+stage(phase,t)+' · '+(a[1]*2)+' ms · '+mm(a[2],0)+' mm';
    case 'glide':return lr[a[2]]+' '+a[0]+'/'+a[1]+' · '+a[3].toFixed(3)+' rad · '+a[4].toFixed(2)+' rad/s';
    case 'done':return t('Holding','静置');
    case 'pd':return 'L '+a[0].toFixed(3)+' · R '+a[1].toFixed(3)+' rad';
    default:throw Error('Unexpected event '+key);
  }
}

export async function controller(signal=new AbortController().signal,python=runtime){
  const [py,bytes,bridge]=await Promise.all([python(),
    pinned({repo,rev:manifest.commit,path:'sim/policy.py',local:'five3887-policy.py',size:3887,sha:manifest.policy},signal),
    read('bridge.py',signal)]);
  signal.throwIfAborted();
  py.FS.writeFile('/entry.py',bytes);
  py.runPython(bridge);
  const raw=py.globals.get('text'),reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent({name,bases,goals,seed,task},keys,t){
    const n=goals.length;
    const inputs=new Float64Array(32+25*n+2*Number(name==='rubiks_turn'));
    const home=JSON.parse(reset(JSON.stringify([name,bases,goals])));
    const state={at:null,path:[],seed,focus:0,decision:null};
    return {
      phase:'ready',i:0,home,
      detail(){return {five3887:state}},
      *step(q,v,p,R){
        const pos=q.length+v.length;
        inputs.set(q);inputs.set(v,q.length);
        for(let i=0;i<n;i++){
          inputs.set(p[i],pos+3*i);inputs.set(R[i],pos+3*n+9*i);
        }
        // Resume the untouched generator exactly once. Yield its observed
        // decisions in order before the simulator can apply the command.
        const [events,path,ctrl]=JSON.parse(tick(inputs));
        for(const [key,line,a,calls,phase,i,end] of events){
          if(!Number.isInteger(keys[key]))throw Error('Missing '+key+' at '+line);
          const sample=value(key,a,t,phase);
          this.phase=phase;this.i=i;
          state.at={line};state.path=path.slice(0,end);
          if(key==='sense'||key==='arm'||key==='scan')state.focus=a[0];
          if(!state.decision){
            const response=(key==='drift'&&a[1])||(key==='scan'&&a[0]<=a[1]);
            if(response||key==='correct'||key==='shift'||
              (key==='segment'&&phase==='carry'&&(task==='marker'||task==='jepa'))){
              state.decision={key,sample,line};
            }
          }
          for(const path of calls)entered(path);
          yield {line:keys[key],value:sample};
        }
        state.at=null;state.path=path;
        return ctrl;
      }
    };
  }
  const versions={python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  return {agent,raw,source,versions,destroy(){reset.destroy();tick.destroy()}};
}

const templates=new Map();
export async function workcell({task='disturb',condition='normal',layout=task==='disturb'?4:1}={},signal){
  const c=['normal','shifted'].indexOf(condition);
  if(!Object.hasOwn(manifest.files,task+'.bin')||c<0||!Number.isInteger(layout)||layout<1||layout>2000)
    throw Error('Unknown 4.2.0 start');
  if(!templates.has(task)){
    const spec=JSON.parse(await read(task+'.bin',signal,true));
    if(spec.rows.length!==4000)throw Error('Incomplete audit');
    templates.set(task,spec);
  }
  const spec=templates.get(task);
  const [seed,...row]=spec.rows[c*2000+layout-1];
  // The positions already include the upstream bench.shifted_scene offset.
  const world=fromTemplate({...spec,rows:[row]},task,seed,0,'3887',null,false);
  return {...world,shifted:!!c,shifts:row[1],split:condition};
}

export function simulation(mj,t,scene,policy,arms){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  let agent;
  scene.agent=(options,keys)=>(agent=policy.agent(options,keys,t));
  const runner=createTask(mj,t,scene,{raw:policy.raw,source:policy.source},arms,describe(scene,t));
  if(scene.name.startsWith('jepa'))runner.camera.start={eye:[.106,-1.21,1.35],target:[0,.08,.27]};
  runner.checkpoint=()=>!!agent.detail().five3887.decision;
  return runner;
}

export async function load({mj,zh=false,signal,options={}}){
  const [policy,scene,arms]=await Promise.all([controller(signal),workcell(options,signal),piper(signal)]);
  signal?.throwIfAborted();
  const runner=simulation(mj,(en,cn)=>zh?cn:en,scene,policy,arms);
  const destroy=runner.destroy;
  runner.destroy=()=>{destroy();policy.destroy()};
  return runner;
}
