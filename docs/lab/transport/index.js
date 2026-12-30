import {invoke,nested,entered} from '../calls.js';
import {controller,starts} from './controller.js';
import {batch} from './dynamics.js';
import {settings,trial} from './settings.js';
import {script,vec,names} from './trace.js';

export async function load({options=settings(new URLSearchParams()),zh=false,signal=new AbortController().signal,compare=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const {revision}=options,team=revision==='hold';
  trial(options);
  const code=await controller(revision,signal,compare,options.local);
  const {lines,guide,emit}=script(team,t);
  const fleet=batch();
  let w,score,run,view,at,path,trail,first,planned;
  function reset(params){
    run=trial(params?.revision?params:options);
    if(run.method!==revision)throw Error('Reload the Transport controller');
    fleet.reset(starts(run.seed),run.mass);
    code.reset(run.index);
    w=fleet.worlds[run.index];score=fleet.scores[run.index];
    at=null;path=[];first=null;planned=null;
    trail=[w.state[16],w.state[17]];
    view={};
  }
  reset();
  function track(line,data){
    if(line===40&&data[0])view.replan=true;
    if(line===46)view.costs=data;
    if(line===49){view.which=data;planned=fleet.clock}
    if(line===50)view.slots=data;
    if(line===51)view.axes=data;
    if(line===84)view.push=data;
    if(line===86){
      view.target=data.map((x,i)=>x+w.state[16+(i%2)]);
    }
    if(line===225)view.hit=data;
    if(line===296)view.target=data;
    if(line===90||line===219)view.command=data;
  }
  function* marker(event){yield event}
  function* control(inputs){
    code.begin(inputs,fleet.clock);
    for(;;){
      const [line,data,stack,calls,visited]=code.next();
      for(const chain of calls)entered(chain.join(' › '));
      path.push(...visited);at=line||null;
      if(!line)return code.action();
      track(line,data);
      yield* nested(stack.join(' › '),marker(emit(line,data)));
    }
  }
  function* step(commands){
    invoke('actuate',()=>fleet.actuate(commands));
    yield emit('force',vec(w.force.subarray(0,2)));
    invoke('pairs',fleet.pairs);
    yield emit('pairs',String(w.bump)+' / 6');
    const mask=invoke('broad',fleet.broad);
    yield emit('broad',names(mask));
    invoke('contacts',()=>fleet.contacts(mask));
    view.contact=w.touch;
    if(first===null&&w.touch)first=fleet.clock+1;
    yield emit('contacts',names(w.touch)+' · F '+vec(w.force.subarray(8)));
    invoke('integrate',fleet.integrate);
    if(fleet.clock%3===0)trail.push(w.state[16],w.state[17]);
    view.integrated=fleet.clock+1;
    yield emit('integrate',vec(w.state.subarray(16,18)));
    invoke('measure',fleet.measure);
    yield emit('measure',(w.done?t('Delivered','送达'):t('Gap ','距离 ')+w.gap.toFixed(4))+' · Δ '+w.progress.toFixed(4));
  }
  function* tick(){
    path=[];at=null;
    view={slots:view.slots,axes:view.axes,which:view.which,costs:view.costs};
    const inputs=invoke('observations',fleet.observations);
    const start=run.index*44;
    yield emit('observe','t '+fleet.clock+' · A '+vec(inputs.subarray(start,start+2)));
    const commands=yield* control(inputs);
    yield* nested('world.step',step(commands));
    return fleet.clock>=1900||(!compare&&score.done);
  }
  const readout=()=>[
    [t('Step','步数'),fleet.clock+' / 1900'],
    [t('Center gap','中心距离'),w.gap.toFixed(3)],
    [t('Team return','团队回报'),score.reward.toFixed(2)]
  ];
  const detail=()=>({transport:{...run,...view,at,path,first,planned,trail,state:w.state,goal:w.goal,clock:fleet.clock,
    delivered:score.done,gap:w.gap,reward:score.reward,progress:w.progress}});
  const time=()=>((view.integrated??fleet.clock)*.1).toFixed(1)+' s';
  return {observationOnly:true,visual:{},dt:.1,tick,reset,readout,detail,time,
    checkpoint:()=>first!==null||score.done||fleet.clock>=1900,
    source:code.source,raw:code.raw,language:'Python',lines,guide,camera:{zh,team},
    ...(compare?{fleet}:{}),dispose:()=>code.destroy()};
}
