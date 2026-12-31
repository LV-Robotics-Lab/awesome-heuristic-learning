import {invoke,nested} from '../calls.js';
import {vector,mm} from '../fetch/trace.js';
import {setup} from './controller.js?v=e1890acd';
import {script,valueOf} from './trace.js';
import {variants} from './settings.js';

export async function load({options,zh=false,compare=false,signal=new AbortController().signal}){
  const t=(en,cn)=>zh?cn:en;
  const {task,seed}=options;
  const {sim,code}=await setup(options,signal,compare);
  if(code.raw.length!==variants[task].size)throw Error('Sawyer program length mismatch');
  const {lines,guide,emit}=script(task,sim.limit,t);
  function gapText(gap){
    // Do not round a narrow near miss onto the threshold shown next to it.
    if(gap!==sim.limit&&mm(gap)===mm(sim.limit)){
      const delta=Math.abs(gap-sim.limit)*1000;
      if(delta<.00005)return (gap>sim.limit?'> ':'< ')+mm(sim.limit);
      return (gap*1000).toFixed(delta<.005?4:2)+' mm';
    }
    return mm(gap);
  }
  const switchable=task==='mw-push'||task==='mw-pick-place'||task==='mw-peg-insert-side';
  let start,clock,o,input,reading,visits,at,phase,contact,firstContact,reached,found,branches;
  let key,intermediate,raw,action,target,prior,ctrl,trail,touched,firstParts;
  function reset(arg){
    start=arg?.seed??seed;
    code.restart();
    input=o=sim.reset(start);
    clock=0;reached=contact=found=false;touched=[];firstParts=[];
    reading={gap:sim.grade().gap};
    firstContact=-1;phase='ready';visits=[];branches=[];
    at=intermediate=raw=action=target=ctrl=null;key='reset';
    prior=sim.data.mocap_pos.slice();
    trail=[Array.from(sim.tracked())];
  }
  reset();
  function row(name,value){key=name;return emit(name,value)}
  function* play(){
    code.begin(input);
    for(;;){
      const [name,values]=code.next();
      const [line,lo,hi]=code.spans[name];
      at={line,span:[lo,hi]};visits.push(line);
      intermediate=values;
      if(name==='carry'){
        const next=values[0]?'goal':'object';
        if(next!==phase){phase=next;branches.push([clock+1,phase])}
        if(phase==='goal')found=true;
      }
      if(name==='action')raw=values;
      yield row(name,valueOf(values));
      if(name==='action')return raw;
    }
  }
  function* step(){
    target=invoke('set_xyz_action',()=>sim.setXYZ(action));
    yield row('target',vector(target,1000)+' mm');
    ctrl=invoke('set_ctrl',()=>sim.control(action));
    yield row('fingers',vector(ctrl));
    invoke('do_simulation',sim.advance);
    touched=invoke('gripper_contact',sim.contact);
    contact=touched.length>0;
    if(contact&&firstContact===-1){
      firstContact=clock+1;firstParts=touched;
      if(!switchable)found=true;
    }
    trail.push(Array.from(sim.tracked()));
    reading=null;
    const pair=contact?' · '+touched.map(x=>x.body+' #'+x.i).join(' + '):'';
    yield row('physics','5 × 2.5 ms · '+time()+pair);
    o=invoke('_get_obs',sim.observe);
    yield row('sense',vector(o.slice(0,4)));
    reading=invoke('evaluate_success',sim.grade);
    reached=reading.success;
    clock++;
    yield row('success',gapText(reading.gap)+' · '+String(reached));
  }
  function* tick(){
    at=raw=action=target=ctrl=intermediate=null;visits=[];
    prior=sim.data.mocap_pos.slice();
    input=o;
    yield row('o',vector(input.slice(0,4)));
    yield* nested('play',play());
    at=intermediate=null;
    action=invoke('clip',()=>sim.clip(raw));
    yield row('clip',vector(action));
    yield* nested('env.step',step());
    return reached||clock===500;
  }
  const done=()=>reached||clock===500;
  const time=()=>((sim.data.time-sim.startTime)*1000).toFixed(1)+' ms';
  const readout=()=>[
    [t('Task error','任务误差'),reading?gapText(reading.gap):'–'],
    [t('Limit','上限'),mm(sim.limit)],
    [t('Completed','已完成'),clock+' / 500']];
  const detail=()=>({sawyer:{
    clock,key,found,phase,contact,firstContact,done:done(),reached,
    at,path:visits,intermediate,opening:sim.opening(),point:Array.from(sim.tracked()),
    tcp:Array.from(sim.tcp()),hand:Array.from(sim.handPos()),object:Array.from(sim.object()),
    input,raw,action,target,prior,ctrl,trail,touched,
    sensed:key==='sense'?Array.from(o.slice(0,4)):null,
    gap:reading?.gap,goal:Array.from(sim.goal)
  }});
  const result=()=>done()?{task,seed:start,steps:clock,success:reached,gap:reading.gap,
    firstContact,firstParts,branches,final:Array.from(o),version:code.version}:null;
  // Verification runs the exact same tick() and inspects its actual inputs
  // and outputs. Fixed-input probes are separate and never advance physics.
  const diagnostic=compare?{
    inspect:()=>({o,input,raw,action,gap:reading?.gap,reached,key,phase,clock,touched}),
    probe(values){
      code.begin(values);
      for(;;){
        const [name,v]=code.next();
        if(name==='action')return [v,sim.clip(v)];
      }
    }
  }:undefined;
  return {dt:.0125,mj:sim.mj,model:sim.model,data:sim.data,tick,reset,detail,time,
    readout,result,diagnostic,checkpoint:()=>found,lines,guide,
    raw:code.raw,source:code.source,language:'Python',
    camera:{family:'mw-golf',task,zh,axis:sim.axis,limit:sim.limit,goal:Array.from(sim.goal),
      groups:Array.from(sim.model.geom_group),gripperShapes:sim.gripperShapes},
    dispose(){code.destroy();sim.close()}};
}
