// Reviewed Python, one call per 2 ms step. The evaluator alone sees the seed.
import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {file,fromTemplate,piper} from '../copula/starts.js';
import {createTask} from '../copula/index.js';
import {entered} from '../calls.js';
import {describe} from './notes.js';

const read=async(path,digest,signal,zip=false)=>new TextDecoder('utf-8',{fatal:true})
  .decode(await file('../piper3658/'+path,digest,signal,zip));
const source='https://github.com/LIHUA919/piper-heuristics/blob/'+manifest.commit+'/sim/policy.py';
const templates=new Map();
const mm=(a,n=2)=>(1000*a).toFixed(n);
const jaws=a=>'L '+mm(a[0],1)+' · R '+mm(a[1],1)+' mm';
const letters='JEPA';

function format(key,a,t,letter){
  switch(key){
    case 'observe':return a.map(x=>mm(x,1)).join(' ')+' mm';
    case 'row':return letters[a[0]]+' · '+mm(a[1])+' mm · '+(a[2]?t('pick','夹取'):t('skip','跳过'));
    case 'hover':return (letter?letters[a[0]]+' · ':'')+mm(a[1])+' mm · '+(a[2]?t('retry','重试'):t('lower','下降'));
    case 'slip':return 'ΔXY '+a.map(x=>mm(x,3)).join(' ')+' mm';
    case 'solve':return a.map(x=>x.toFixed(2)).join(' ');
    case 'pair':return mm(a[0],1)+' mm · R '+a[1].toFixed(2)+' rad';
    case 'move':return (a[0]<0?'L+R':'LR'[a[0]])+' · '+a[1]+' / '+a[2]+' · '+a[3].toFixed(4)+' rad';
    case 'wait':
    case 'rest':return jaws(a);
    case 'done':return a;
    case 'pd':return 'L '+a[0].toFixed(3)+' · R '+a[1].toFixed(3)+' rad';
    default:throw Error('Unknown policy operation '+key);
  }
}

export async function controller(signal){
  const [py,raw,bridge]=await Promise.all([runtime(),
    read('policy.py.txt',manifest.files.source,signal),read('bridge.py',manifest.files.bridge,signal)]);
  signal?.throwIfAborted();
  py.FS.writeFile('/policy.py',raw);
  py.runPython(bridge);
  const reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent({name,bases,goals},keys,t){
    const home=JSON.parse(reset(JSON.stringify([name,bases,goals])));
    const n=goals.length,cube=name==='rubiks_turn',letter=name.startsWith('jepa');
    const inputs=new Float64Array(32+25*n+2*Number(cube));
    let state={segment:null,at:null,path:[],focus:0,decision:null,sweep:0};
    return {
      phase:'',i:0,home,
      detail(){return {piper3658:state}},
      *step(q,v,p,R){
        const start=q.length+v.length;
        inputs.set(q);inputs.set(v,q.length);
        for(let i=0;i<n;i++){
          inputs.set(p[i],start+3*i);inputs.set(R[i],start+3*n+9*i);
        }
        // Keep the observations and physical state fixed through every event
        // from this one invocation. Only Trial.tick may write the command.
        const [events,path,ctrl]=JSON.parse(tick(inputs));
        for(const [key,line,payload,calls,phase,i,end,segment] of events){
          if(!Number.isInteger(keys[key]))throw Error('Unmapped policy row '+key+' at '+line);
          const value=format(key,payload,t,letter);
          this.phase=phase;this.i=i;
          state.at={line};state.path=path.slice(0,end);state.focus=i;
          if(segment)state.segment=segment;
          if(key==='row'){
            state.focus=payload[0];state.sweep=payload[3];
            if(payload[2]&&state.sweep===2)state.decision={kind:'regrip',value};
          }
          if(key==='hover'&&payload[2])state.decision={kind:'retry',value};
          if(key==='pair'&&payload[1]&&!state.decision)state.decision={kind:'turn',value};
          if(key==='slip'&&name!=='jepa_perturb'&&!state.decision)state.decision={kind:'slip',value};
          for(const name of calls)entered(name);
          yield {line:keys[key],value};
        }
        state.at=null;state.path=path;
        return ctrl;
      }
    };
  }
  const versions={python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  return {agent,raw,source,versions,destroy(){reset.destroy();tick.destroy()}};
}

export async function workcell({task='disturb',layout=manifest.examples[task]?.[0]}={},signal){
  const i=layout-1,seed=manifest.seeds[task]?.[i];
  if(!Number.isSafeInteger(seed))throw Error('Unknown PiPER holdout start');
  if(!templates.has(task)){
    const spec=JSON.parse(await read(task+'.bin',manifest.files[task],signal,true));
    if(spec.rows.length!==manifest.seeds[task].length)throw Error('Incomplete PiPER holdout');
    templates.set(task,spec);
  }
  return fromTemplate(templates.get(task),task,seed,i,'3658',null,false);
}

export function simulation(mj,t,scene,policy,arms){
  let agent;
  scene.agent=(options,keys)=>(agent=policy.agent(options,keys,t));
  const runner=createTask(mj,t,scene,{raw:policy.raw,source:policy.source},arms,describe(scene,t));
  // Leave clearance above the two raised elbows in the overview. The detail
  // framing and camera controls still follow the shared Copula stage.
  if(scene.name.startsWith('jepa')){
    const start=runner.camera.start;
    start.eye=start.eye.map((x,i)=>start.target[i]+1.18*(x-start.target[i]));
  }
  runner.checkpoint=()=>!!agent.detail().piper3658.decision;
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
