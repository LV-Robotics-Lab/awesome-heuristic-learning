// Original, byte-verified PzMNo1 programs. Separate MjData handles prevent
// scratch inverse-kinematics and pad clearance checks from moving the robot.
import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {file,fromTemplate,piper} from '../copula/starts.js';
import {createTask} from '../copula/index.js';
import {entered} from '../calls.js';
import {describe,stage} from './notes.js';

const repo='https://github.com/PzMNo1/solved-jepa-4plus1-hl';
const templates=new Map();
const read=async(path,signal,zipped=false)=>new TextDecoder('utf-8',{fatal:true})
  .decode(await file('../jepa4plus1/'+path,manifest.files[path],signal,zipped));
const mm=(v,n=2)=>(1000*v).toFixed(n);
const xyz=v=>v.map(x=>mm(x,1)).join(' ')+' mm';
const hand=x=>x<0?'L+R':'LR'[x];
const fmt=(key,v,t)=>{
  switch(key){
    case 'sense':return '#'+(v[0]+1)+' · '+xyz(v[1]);
    case 'drift':case 'height':return 'JEPA'[v[0]]+' · '+mm(v[1])+' mm';
    case 'clear':return 'JEPA'[v[0]]+' · '+v[1]+' / 3';
    case 'stroke':return 'JEPA'[v[0]]+' · '+xyz(v.slice(1));
    case 'slide':case 'marker':return hand(v[0])+' · '+xyz(v[1]);
    case 'anchor':return 'Δ '+xyz(v);
    case 'ik':return hand(v[0])+' · ε '+v[1].toExponential(2);
    case 'queue':return v[1]?t('Done','已完成'):v[0]+t(' moves',' 个动作');
    case 'motion':return hand(v[0])+' · '+stage(v[1],t)+' · '+(v[2]*2)+' ms';
    case 'smooth':return stage(v[0],t)+' '+v[1]+'/'+v[2]+' · '+(100*v[3]).toFixed(1)+'%';
    case 'control':return 'L '+v[0].toFixed(3)+' · R '+v[1].toFixed(3)+' rad';
    default:throw Error('Unknown operation '+key);
  }
};

function scratch(mj,scene){
  const m=mj.MjModel.from_xml_string(scene.xml);
  const d=new mj.MjData(m),xyz=new mj.DoubleBuffer(3*m.nv),rot=new mj.DoubleBuffer(3*m.nv);
  const mat=new mj.DoubleBuffer(9),closest=new mj.DoubleBuffer(6);
  const jac=new Float64Array(6*m.nv),links=new Float64Array(24);
  const bodies={},names=['Llink6','Rlink6'];
  for(const k of [...names,...scene.goals.map((_,i)=>'item'+i)])
    bodies[k]=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,k);
  const geoms={L7:mj.mj_name2id(m,mj.mjtObj.mjOBJ_GEOM.value,'L7')};
  const fields={nv:m.nv,qpos:Array.from(m.qpos0),limits:Array.from(m.jnt_range),bodies,geoms};
  for(const key of ['geom_pos','geom_bodyid','geom_quat','geom_size'])fields[key]=Array.from(m[key]);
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
    rotation(...a){mj.mju_quat2Mat(mat,Float64Array.from(a));return mat.GetView().slice()},
    distance(a,b,limit,...pose){
      d.geom_xpos.set(pose.slice(0,3),3*a);d.geom_xmat.set(pose.slice(3,12),9*a);
      d.geom_xpos.set(pose.slice(12,15),3*b);d.geom_xmat.set(pose.slice(15),9*b);
      return mj.mj_geomDistance(m,d,a,b,limit,closest);
    }
  };
  return {fields,api,destroy(){for(const part of [closest,mat,rot,xyz,d,m])part.delete()}};
}

export async function controller(revision='v2',signal=new AbortController().signal){
  if(!Object.hasOwn(manifest.pins,revision))throw Error('Unknown PzMNo1 revision');
  const source=repo+'/blob/'+manifest.pins[revision]+'/sim/policy.py';
  const [py,raw,bridge]=await Promise.all([runtime(),read('policy-'+revision+'.py.txt',signal),
    read('bridge.py.txt',signal)]);
  signal.throwIfAborted();
  py.runPython(bridge);
  const install=py.globals.get('install');
  try{install(raw)}finally{install.destroy()}
  const reset=py.globals.get('reset'),tick=py.globals.get('tick');
  function agent(scene,keys,t,ik,responding){
    const {name,bases,goals,task}=scene,n=goals.length;
    const inputs=new Float64Array(32+25*n+2*Number(name==='rubiks_turn'));
    const home=JSON.parse(reset(JSON.stringify([name,bases,goals,ik.fields]),ik.api));
    const state={at:null,path:[],focus:0,decision:null,arm:-1};
    return {
      phase:'ready',i:-1,home,
      detail(){return {pzm:state}},
      *step(q,v,p,R){
        const pos=q.length+v.length;
        inputs.set(q);inputs.set(v,q.length);
        for(let i=0;i<n;i++){
          inputs.set(p[i],pos+3*i);inputs.set(R[i],pos+3*n+9*i);
        }
        const [events,lines,ctrl]=JSON.parse(tick(inputs));
        for(const [key,ln,a,paths,phase,i,end] of events){
          if(!Number.isInteger(keys[key]))throw Error('Unmapped operation '+key+' on line '+ln);
          this.i=i;this.phase=phase;
          const value=fmt(key,a,t);
          state.at={line:ln};state.path=lines.slice(0,end);
          if(['sense','clear','stroke','marker','height','drift'].includes(key))state.focus=a[0];
          if(key==='motion')state.arm=a[0];
          // These checks control the inspection button only. The policy
          // observes no disturbance flag, future command or result.
          if(state.decision==null){
            if(task==='cube'&&key==='motion'&&phase==='turn'||
               task==='pods'&&key==='anchor'||
               task==='marker'&&key==='motion'&&phase==='transfer'||
               task==='jepa'&&key==='motion'&&phase==='lift'||
               task==='disturb'&&key==='motion'&&responding(i)&&['recover','approach'].includes(phase))
              state.decision={key,ln,value,phase};
          }
          for(const path of paths)entered(path);
          yield {line:keys[key],value};
        }
        state.at=null;state.path=lines;
        return ctrl;
      }
    };
  }
  const versions={python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  return {revision,agent,raw,source,versions,destroy(){reset.destroy();tick.destroy()}};
}

export async function workcell({task='cube',draw='v1',layout=task==='cube'&&draw==='v1'?57:1,revision='v2'}={},signal){
  const seed=manifest.seeds[task]?.[draw]?.[layout-1];
  if(!Number.isSafeInteger(seed)||!Object.hasOwn(manifest.pins,revision))throw Error('Unknown PzMNo1 start');
  if(!templates.has(task)){
    const spec=JSON.parse(await read(task+'.bin',signal,true));
    if(spec.rows.length!==200)throw Error('Incomplete JEPA holdout');
    templates.set(task,spec);
  }
  const world=fromTemplate(templates.get(task),task,seed,(draw==='v2'?100:0)+layout-1,revision,null,false);
  world.split=draw===revision?'holdout':'cross';
  world.draw=draw;world.layout=layout;
  return world;
}

export function simulation(mj,t,scene,policy,arms){
  if(mj.mj_versionString()!=='4.2.0'||policy.revision!==scene.revision)throw Error('PzMNo1 version mismatch');
  let agent,runner;
  const ik=scratch(mj,scene);
  const responding=i=>runner.detail().pushStep!=null&&scene.kick[2]===i;
  scene.agent=(input,keys)=>(agent=policy.agent(input,keys,t,ik,responding));
  try{runner=createTask(mj,t,scene,{raw:policy.raw,source:policy.source},arms,describe(scene,t))}
  catch(e){ik.destroy();throw e}
  if(scene.name.startsWith('jepa'))
    runner.camera.start={eye:[.106,-1.21,1.35],target:[0,.08,.27]};
  const release=runner.destroy;
  runner.destroy=()=>{release();ik.destroy()};
  runner.checkpoint=()=>agent.detail().pzm.decision!=null;
  return runner;
}
export async function load({mj,zh=false,signal,options={}}){
  if(options.key){
    const v3=await import('../pz3/index.js');
    return v3.load({mj,zh,signal,options});
  }
  const [policy,scene,arms]=await Promise.all([controller(options.revision,signal),workcell(options,signal),piper(signal)]);
  signal?.throwIfAborted();
  const runner=simulation(mj,(en,cn)=>zh?cn:en,scene,policy,arms),release=runner.destroy;
  runner.destroy=()=>{release();policy.destroy()};
  return runner;
}
