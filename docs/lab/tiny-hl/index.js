import manifest from './manifest.js';
import {runtime} from '../jepa2265/source.js';
import {file,fromTemplate,piper} from '../copula/starts.js';
import {verified} from '../upstream.js';
import {createTask} from '../copula/index.js';
import {entered,invoke} from '../calls.js';
import {describe,format} from './notes.js';

const root='https://github.com/yuluoyikuang-v5/TinyHL/blob/'+manifest.commit+'/';
const read=async(name,signal,gz=true)=>new TextDecoder('utf-8',{fatal:true})
  .decode(await file('../tiny-hl/'+name,manifest.files[name],signal,gz));
const templates=new Map();
async function data(name,signal){
  if(!templates.has(name))templates.set(name,JSON.parse(await read(name+'.bin',signal)));
  return templates.get(name);
}

export async function workcell({task='fault',layout=task==='fault'?21:1,revision='patch'}={},signal){
  if(!['fault','pods','cube','marker','disturb','jepa'].includes(task)||!Number.isInteger(layout)||
    layout<1||layout>(task==='fault'?1000:100)||!['base','patch'].includes(revision))
    throw Error('Unknown TinyHL start');
  const fault=task==='fault',i=layout-1;
  const [spec,conditions]=await Promise.all([data(fault?'pods':task,signal),fault?data('conditions',signal):null]);
  const [seed,session,kind,severity,push,sign,sha]=conditions?.[i]??[451000+i];
  if(!fault)revision='base';
  const scene=fromTemplate(spec,fault?'pods':task,seed,fault?100+i:i,revision,null,false);
  return {...scene,split:fault?'holdout':'standard',fault:fault?{session,kind,severity,push,sign}:null,
    sha:revision==='patch'?sha:manifest.base};
}

export async function controller(signal,python=runtime){
  const [py,bridge,programs]=await Promise.all([python(),read('bridge.py',signal,false),data('policies',signal)]);
  signal?.throwIfAborted();
  // Check the exact UTF-8 bytes of each of the nine archived programs.
  for(const [sha,code] of Object.entries(programs))await verified(new TextEncoder().encode(code),sha);
  py.runPython(bridge);
  const install=py.globals.get('install'),reset=py.globals.get('reset'),tick=py.globals.get('tick');
  const versions={python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  return {programs,versions,install,reset,tick,destroy(){install.destroy();reset.destroy();tick.destroy()}};
}

function configureFault(mj,m,d,{kind,severity}){
  if(kind==='mass'){
    const initial=d.qpos.slice();
    m.body_mass[19]*=severity;
    for(let i=0;i<3;i++)m.body_inertia[57+i]*=severity;
    mj.mj_setConst(m,d);
    d.qpos.set(initial);
  }else if(kind==='grip'){
    for(const finger of ['L7','L8','R7','R8']){
      const id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_GEOM.value,finger);
      if(id<0)throw Error('Missing finger '+finger);
      for(let i=0;i<3;i++)m.geom_friction[3*id+i]*=severity;
    }
  }
}

function agent(scene,keys,d,t,policy,responding){
  const {task,name,bases,goals,fault,seed,sha,revision}=scene,n=goals.length;
  const home=JSON.parse(policy.reset(JSON.stringify([name,bases,goals,!!fault])));
  const delay=fault?.kind==='delay'?fault.severity:0;
  const inputs=new Float64Array((fault?32:d.qpos.length+d.qvel.length)+n*12);
  const state={at:null,path:[],seed,fault,revision,size:policy.programs[sha].length,focus:0,
    decision:null,segment:null,impulse:null,step:0};
  const queue=[];
  return {
    home,phase:0,i:-1,
    detail(){return {tiny:state}},
    *step(q,v,p,R){
      const pos=fault?32:q.length+v.length;
      inputs.set(fault?q.subarray(0,16):q);inputs.set(fault?v.subarray(0,16):v,fault?16:q.length);
      for(let i=0;i<n;i++){
        inputs.set(p[i],pos+3*i);inputs.set(R[i],pos+3*n+9*i);
      }
      if(fault?.kind==='bias'){
        inputs[pos+1]+=fault.severity*.001;
        yield {line:keys.bias,value:(1000*inputs[pos+1]).toFixed(2)+' mm'};
      }
      const [events,path,ctrl,phase,item]=JSON.parse(policy.tick(inputs));
      for(const [key,line,a,paths,end] of events){
        if(!Number.isInteger(keys[key]))throw Error('Missing '+key+' at '+line);
        state.at={line};state.path=path.slice(0,end);
        const value=format(key,a,t);
        if(key==='target'||key==='changed')state.focus=a[0];
        if(key==='segment'){
          state.segment=a[0];state.focus=a[2];this.i=a[2];this.phase=a[6];
        }
        if(key==='control'||key==='home'){this.phase=phase;this.i=item}
        if(!state.decision){
          const transfer=key==='segment'&&a[0]===4&&task!=='disturb'&&task!=='pods';
          const correction=key==='adjust'&&a[0]===5;
          const detected=task==='disturb'&&(
            key==='changed'&&a[1]&&responding(a[0])||
            key==='segment'&&a[0]===0&&responding(a[2]));
          if(transfer||correction||detected)state.decision={key,line,value};
        }
        for(const path of paths)entered(path);
        yield {line:keys[key],value};
      }
      this.phase=phase;this.i=item;
      state.at=null;state.path=path;
      if(delay){
        if(!queue.length)for(let i=0;i<delay;i++)queue.push(ctrl);
        queue.push(ctrl);
        const applied=invoke('queue.popleft',()=>queue.shift());
        yield {line:keys.delay,value:'L '+applied[0].toFixed(3)+' · R '+applied[7].toFixed(3)+' rad'};
        return applied;
      }
      return ctrl;
    }
  };
}

export function simulation(mj,t,scene,policy,arms){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const {name,fault,sha,revision}=scene;
  const raw=policy.programs[sha],source=root+(revision==='patch'?'simulation-data.zip':'V3.py');
  policy.install(raw);
  const ui=describe(scene,t,raw);
  let controller,runner,configured=false;
  const responding=i=>runner.detail().pushStep!=null&&scene.kick[2]===i;
  scene.agent=(input,keys,m,d)=>{
    if(fault&&!configured){
      configureFault(mj,m,d,fault);
      configured=true;
    }
    return controller=agent(input,keys,d,t,policy,responding);
  };
  runner=createTask(mj,t,scene,{raw,source},arms,ui);
  // Keep the well in frame during the lift and wrist correction.
  if(name==='airpods_insert')Object.assign(runner.camera,{eye:[.056,-.32,.291],target:[0,0,-.019]});
  if(name.startsWith('jepa'))runner.camera.start={eye:[.106,-1.21,1.35],target:[0,.08,.27]};
  if(fault){
    // Apply the physical pulse immediately before mj_step, after d.ctrl.
    // Neither the test condition nor the impulse schedule goes to Python.
    const tick=runner.tick;
    runner.tick=function*(){
      const state=controller.detail().tiny,k=state.step;
      const force=0.0261*fault.sign;
      for(const event of tick()){
        yield event;
        if(event.line===ui.keys.write&&(k===fault.push||k===fault.push+55)){
          runner.data.xfrc_applied[19*6+1]=k===fault.push?force:0;
          state.impulse=k===fault.push?force:null;
          yield {line:ui.keys.pulse,value:(state.impulse||0).toFixed(4)+' N'};
        }
      }
      state.step++;
      return !!runner.verdict();
    };
  }
  runner.checkpoint=()=>!!controller.detail().tiny.decision;
  return runner;
}

export async function load({mj,zh=false,signal,options={}}){
  const [policy,scene,arms]=await Promise.all([controller(signal),workcell(options,signal),piper(signal)]);
  signal?.throwIfAborted();
  const runner=simulation(mj,(en,cn)=>zh?cn:en,scene,policy,arms),release=runner.destroy;
  runner.destroy=()=>{release();policy.destroy()};
  return runner;
}
