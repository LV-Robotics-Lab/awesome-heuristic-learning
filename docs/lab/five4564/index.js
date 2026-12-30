// The executable comes directly from evildoer798. It is never stored here.
// The two MuJoCo data handles separate policy IK from the live trial.
import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {pinned} from '../jepa2265/simulation.js';
import {file,fromTemplate,piper} from '../copula/starts.js';
import {createTask} from '../copula/index.js';
import {entered} from '../calls.js';
import {describe,stage} from './notes.js';

const repo='evildoer798/heuristic-learning-five-tasks';
const source='https://github.com/'+repo+'/blob/'+manifest.commit+'/policy.py';
const templates=new Map();
const read=async(path,signal,zip=false)=>new TextDecoder('utf-8',{fatal:true})
  .decode(await file('../five4564/'+path,manifest.files[path],signal,zip));
const mm=(a,n=2)=>(1000*a).toFixed(n);
const xyz=v=>v.map(x=>mm(x,1)).join(' ')+' mm';
const lr=a=>'L '+a[0].toFixed(3)+' · R '+a[1].toFixed(3)+' rad';

function format(key,a,t){
  switch(key){
    case 'sense':return '#'+(a[0]+1)+' · '+xyz(a[1]);
    case 'drift':return 'JEPA'[a[0]]+' · '+mm(a[1])+' mm';
    case 'revisit':return 'JEPA'[a[0]]+' · '+a[1]+' / 3';
    case 'solve':return a.map(x=>x.toFixed(2)).join(' ');
    case 'align':
    case 'arc':return xyz(a);
    case 'motion':
    case 'plan':return 'LR'[a[0]]+' · '+stage(a[1],t)+' · '+(a[2]*2)+' ms';
    case 'yield':return 'L '+a[0].toFixed(3)+' rad · '+mm(a[1],1)+' mm';
    case 'path':return 'ΔXY '+a.slice(0,2).map(x=>mm(x,3)).join(' ')+' mm';
    case 'turn':return '#'+(a[0]+1)+' · '+a[1]+' · R '+a[2].toFixed(3)+' rad';
    case 'pd':return lr(a);
    default:throw Error('Unknown operation '+key);
  }
}

function kinematics(mj,xml){
  const m=mj.MjModel.from_xml_string(xml);
  const d=new mj.MjData(m),xyz=new mj.DoubleBuffer(3*m.nv),rot=new mj.DoubleBuffer(3*m.nv);
  const q=new mj.DoubleBuffer(4),jac=new Float64Array(6*m.nv),links=new Float64Array(24);
  const bodies={},names=['Llink6','Rlink6'];
  for(const k of names)bodies[k]=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,k);
  const fields={nv:m.nv,qpos:Array.from(m.qpos0),limits:Array.from(m.jnt_range),bodies};
  const api={
    kin(...a){
      d.qpos.set(a);
      mj.mj_kinematics(m,d);
      for(let i=0;i<2;i++){
        const id=bodies[names[i]];
        links.set(d.xpos.subarray(3*id,3*id+3),12*i);
        links.set(d.xmat.subarray(9*id,9*id+9),12*i+3);
      }
      return links;
    },
    com(){mj.mj_comPos(m,d)},
    jac(id,x,y,z){
      mj.mj_jac(m,d,xyz,rot,Float64Array.of(x,y,z),id);
      jac.set(xyz.GetView());jac.set(rot.GetView(),3*m.nv);
      return jac;
    },
    quat(...a){mj.mju_mat2Quat(q,Float64Array.from(a));return q.GetView().slice()}
  };
  return {fields,api,destroy(){for(const part of [q,xyz,rot,d,m])part.delete()}};
}

export async function controller(signal=new AbortController().signal){
  const [py,bytes,bridge]=await Promise.all([runtime(),
    pinned({repo,rev:manifest.commit,path:'policy.py',local:'five4564-policy.py',size:4564,sha:manifest.policy},signal),
    read('bridge.py',signal)]);
  signal.throwIfAborted();
  py.FS.writeFile('/entry.py',bytes);
  py.runPython(bridge);
  const raw=py.globals.get('text'),reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent({name,bases,goals},keys,t,ik,response){
    const n=goals.length;
    const inputs=new Float64Array(32+25*n+2*Number(name==='rubiks_turn'));
    const home=JSON.parse(reset(JSON.stringify([name,bases,goals,ik.fields]),ik.api));
    const state={at:null,path:[],focus:0,decision:null};
    return {
      phase:'',i:0,home,
      detail(){return {five4564:state}},
      *step(q,v,p,R){
        const pos=q.length+v.length;
        inputs.set(q);inputs.set(v,q.length);
        for(let i=0;i<n;i++){
          inputs.set(p[i],pos+3*i);inputs.set(R[i],pos+3*n+9*i);
        }
        // Expose only the prefix measured at this operation. The arm is still
        // at the input pose until trial.js writes ctrl and calls mj_step.
        const [events,path,ctrl]=JSON.parse(tick(inputs));
        for(const [key,at,a,calls,phase,i,end] of events){
          if(!Number.isInteger(keys[key]))throw Error('Missing '+key+' at '+at.line);
          const value=format(key,a,t);
          this.phase=phase;this.i=i;
          state.at=at;state.path=path.slice(0,end);
          if(key==='sense'||key==='revisit')state.focus=a[0];
          if(key==='motion'||key==='plan')state.focus=i;
          if(!state.decision){
            if(key==='revisit'&&response(i))state.decision={kind:'revisit',value};
            if(key==='motion'&&phase==='recover'&&response(i))state.decision={kind:'recover',value};
            if(key==='align'&&name!=='jepa_perturb')state.decision={kind:'align',value};
            if(key==='arc')state.decision={kind:'arc',value};
            if(key==='turn'&&phase==='turn')state.decision={kind:'turn',value};
          }
          for(const path of calls)entered(path);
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

export async function workcell({task='disturb',condition='normal',layout=task==='disturb'?4:1}={},signal){
  const c=['normal','shifted'].indexOf(condition);
  const seed=manifest.seeds[task]?.[c]?.[layout-1];
  if(!Number.isSafeInteger(seed))throw Error('Unknown five-task start');
  if(!templates.has(task)){
    const spec=JSON.parse(await read(task+'.bin',signal,true));
    if(spec.rows.length!==200)throw Error('Incomplete five-task holdout');
    templates.set(task,spec);
  }
  const world=fromTemplate(templates.get(task),task,seed,layout-1+100*c,'4564',null,!!c);
  world.split=condition;
  return world;
}

export function simulation(mj,t,scene,policy,arms){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  let agent,runner;
  const ik=kinematics(mj,scene.xml);
  // A missed pickup can trigger recovery before the impulse. Only mark a
  // response once the evaluator has actually pushed the same letter.
  const response=i=>scene.task!=='disturb'||(runner.detail().pushStep!=null&&scene.kick[2]===i);
  scene.agent=(options,keys)=>(agent=policy.agent(options,keys,t,ik,response));
  try{runner=createTask(mj,t,scene,{raw:policy.raw,source:policy.source},arms,describe(scene,t,policy.raw))}
  catch(e){ik.destroy();throw e}
  if(scene.name.startsWith('jepa')){
    // The home pose raises both grippers well above the tabletop.
    runner.camera.start={eye:[.106,-1.21,1.35],target:[0,.08,.27]};
  }
  const destroy=runner.destroy;
  runner.destroy=()=>{destroy();ik.destroy()};
  runner.checkpoint=()=>!!agent.detail().five4564.decision;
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
