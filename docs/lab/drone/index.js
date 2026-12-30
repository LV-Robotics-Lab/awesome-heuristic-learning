import {invoke,nested,entered} from '../calls.js';
import {start} from './layout.js';
import {controller,observations} from './controller.js';
import {flight} from './dynamics.js';
import {data} from './starts.js';
import {script,vec,reason,mask} from './trace.js';

export async function load({options={},seed=250000,zh=false,signal=new AbortController().signal,compare=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const tracking=options.rule!=='fixed';
  const code=await controller(signal,compare);
  const {lines,guide,emit}=script(tracking,t);
  const world=flight(data.model),s=world.s;
  const inputs=new Float32Array(47),action=new Float32Array(4),aim=new Float32Array(3);
  let scene,layout,path,at,trail,view,ready,exit;
  function reset(value=seed){
    layout=value;
    scene=start(value);
    world.reset(scene);
    aim.set(scene.pos);action.fill(0);
    at=null;path=[];trail=[...s.pose];view={};ready=false;exit='';
  }
  reset();
  function record(calls,visited){
    for(const chain of calls)entered(chain.join(' › '));
    path.push(...visited);
  }
  function* marker(e){yield e}
  function* control(obs){
    code.begin(obs);
    for(;;){
      const [line,values,stack,calls,visited]=code.next();
      record(calls,visited);at=line||null;
      if(!line)return;
      if(line===87){view.base=values.slice(1);view.sample=values[0];view.look=!!view.target;}
      if(line===170){view.choice=values[0];view.shift=values.slice(1);}
      if(line===176){view.weight=values[1];view.adjusted=values.slice(2);}
      if(line===182){
        view.target=values;aim.set(values);
        view.delta=values.map((x,i)=>x-view.base[i]);
      }
      if(line===188)view.error=values;
      if(line===193)view.bias=values[1];
      if(line===205){view.action=values;action.set(values);}
      yield* nested(stack.join(' › '),marker(emit(line,values)));
    }
  }
  function* substep(){
    invoke('onboard',world.onboard);
    yield emit('onboard',Array.from(s.rpmGoal,x=>Math.round(x)).join(' '));
    invoke('integrate',world.integrate);
    yield emit('integrate',((s.sub-1)%10+1)+'/10 · '+vec(s.pose));
  }
  function* step(){
    invoke('actuate',()=>world.actuate(action));
    yield emit('actuate',vec(s.applied));
    for(let i=0;i<10;i++)yield* nested('substep',substep());
    invoke('sense',world.sense);
    trail.push(...s.pose);
    const hit=s.pass?.pass;
    yield emit('sense',s.disabled?reason(s.disabled,t):hit?'G'+(s.pass.gate+1)+' · yz '+vec([s.pass.y,s.pass.z]):
      'G '+mask(s.gates)+' · P '+mask(s.poles));
  }
  function* tick(){
    path=[];at=null;view={};
    const obs=invoke('observations',()=>observations(inputs,s,scene));
    yield emit('observe',vec(s.pos)+' · G '+mask(s.gates));
    if(!ready){
      const [duration,n,calls,visited]=code.reset(obs,tracking);
      record(calls,visited);ready=true;
      yield* nested('Pilot.__init__',marker(emit('init',n+' · '+duration.toFixed(2)+' / 1.28 s')));
    }
    yield* control(obs);
    yield* nested('step',step());
    const [end,calls,visited]=code.callback();
    record(calls,visited);
    exit=s.disabled||(end?'clock':s.tick>=1500?'limit':'');
    yield* nested('Pilot.step_callback',marker(emit('callback',(end?'True':'False')+(s.disabled?' · LSY  '+reason(s.disabled,t):''))));
    return !!exit;
  }
  function checkpoint(){
    if(!(s.gates&2)||s.count!==1)return false;
    return tracking?at===170&&view.choice===1:at===87&&!view.look;
  }
  const readout=()=>[
    [t('Passes','过门'),s.count+' / 5'],
    [t('Speed','速度'),Math.hypot(...s.vel).toFixed(2)+' m/s'],
    [t('Last pass','最近过门'),s.count?(s.checkpoints.at(-1).step/50).toFixed(2)+' s':'–']
  ];
  const detail=()=>({drone:{layout,tracking,at,path,trail,view,exit,pose:s.pose,quat:s.quat,vel:s.vel,rpm:s.rpm,
      phase:s.rotors,applied:s.applied,gates:s.gates,poles:s.poles,count:s.count,checkpoints:s.checkpoints,
      tick:s.tick,sub:s.sub,disabled:s.disabled,aim,ready,action}});
  const time=()=>(s.sub/500).toFixed(3)+' s';
  return {observationOnly:true,visual:{},dt:.02,tick,reset,readout,detail,time,checkpoint,
    source:code.source,raw:code.raw,language:'Python',lines,guide,camera:{zh,tracking},
    ...(compare?{s,action,aim}:{}),dispose:()=>code.destroy()};
}
