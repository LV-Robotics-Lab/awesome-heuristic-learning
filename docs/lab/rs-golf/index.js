import {invoke,nested,entered} from '../calls.js';
import {fixed} from '../jepa2265/simulation.js';
import {loadPy312} from '../py312.js';
import {fixtures} from './fixtures.js';
import {world} from './world.js';
import {script} from './trace.js';
import {pandaTasks} from './settings.js';

const metric=x=>(1000*x).toFixed(2)+' mm';
const fmt=x=>typeof x==='boolean'?(x?'True':'False'):x===0?'0':
  Math.abs(x)<.00005?x.toExponential(2):x.toFixed(5).replace(/\.?0+$/,'');
const vector=a=>'['+Array.from(a,fmt).join(', ')+']';
const pos=p=>Array.from(p,x=>(1000*x).toFixed(2)).join(' / ')+' mm';

async function setup(options,signal,compare){
  const {task}=options;
  const program=fixtures.programs[task];
  if(!Object.hasOwn(pandaTasks,task))throw Error('Unknown Panda task');
  const [sim,text,bridge]=await Promise.all([world(task,signal),
    fixed(new URL('./'+task+'.py.txt',import.meta.url),program.sha,signal),
    fixed(new URL('./trace.py?v='+fixtures.bridge,import.meta.url),fixtures.bridge,signal)]);
  try{
    if(text.length!==pandaTasks[task].size)throw Error('Panda source size mismatch');
    const py=await loadPy312();
    signal.throwIfAborted();
    py.runPython(bridge);
    const prepare=py.globals.get('prepare');
    let spans;
    try{spans=JSON.parse(prepare(text,task,compare))}finally{prepare.destroy()}
    const start=py.globals.get('begin'),stop=py.globals.get('advance'),restart=py.globals.get('restart');
    const source='https://github.com/tantansir/policy-golf/blob/'+fixtures.rev+'/'+program.path;
    return {sim,text,spans,start,restart,source,
      next:()=>JSON.parse(stop()),version:py.runPython('np.__version__'),
      destroy(){start.destroy();stop.destroy();restart.destroy();sim.close()}};
  }catch(e){sim.close();throw e}
}

export async function load({options,zh=false,compare=false,signal=new AbortController().signal}){
  const t=(en,cn)=>zh?cn:en;
  const {task,seed,servo=false}=options;
  const lift=task==='rs-Lift',stack=task==='rs-Stack',can=task==='rs-PickPlaceCan';
  const code=await setup(options,signal,compare),{sim}=code;
  const {lines,guide,event}=script(task,t,servo);
  let reads,start,o,input,clock,sub,key,trail,visits,at,raw,action,goal,finger,next,
      reading,reached,touch,firstGrip,firstHigh,firstRelease,branches,measured,
      active,phase,coarse,peaks,history;
  function reset(arg){
    start=arg?.seed??seed;
    code.restart();
    input=o=sim.reset(start);
    clock=sub=0;reached=false;phase='ready';key='reset';
    at=raw=action=goal=finger=next=reading=null;
    firstGrip=firstHigh=firstRelease=0;reads=[];visits=[];branches=[];
    touch=sim.contacts();measured={};active=coarse=null;
    trail=[Array.from(sim.current())];
    peaks=new Float64Array(7);history=[];
  }
  reset();
  const emit=(name,value)=>{key=name;return event(name,value)};
  const done=()=>reached||clock===500;
  const time=()=>sim.data.time.toFixed(3)+' s';
  function* play(){
    code.start(input);
    for(;;){
      const [name,value,calls,indexed]=code.next();
      reads=indexed;
      for(const call of calls)entered(call);
      const [line,i,j]=code.spans[name];
      at={line,span:[i,j]};visits.push(line);
      measured[name]=active=value;
      if(name==='high'){
        const choice=value[0]?'goal':'item';
        if(choice!==phase){phase=choice;branches.push([clock+1,choice])}
        if(choice==='goal'&&!firstHigh)firstHigh=clock+1;
      }
      if(name==='release'&&value[0]&&!firstRelease)firstRelease=clock+1;
      if(name==='action')raw=value;
      yield emit(name,value.length===1?fmt(value[0]):vector(value));
      if(name==='action')return;
    }
  }
  function torques(){
    const ctrl=sim.data.ctrl;
    invoke('run_controller',sim.arm.control);
    for(let j=0;j<7;j++)peaks[j]=Math.max(peaks[j],Math.abs(ctrl[j]));
    history.push(Array.from(ctrl.subarray(0,7)));
  }
  function* step(){
    for(let i=1;i<=25;i++){
      const expand=i===1||servo;
      invoke('mj_step1',sim.step1);
      if(expand){
        touch=invoke('contacts',sim.contacts);
        yield emit('first',i+'/25 · '+pos(sim.eef()));
      }
      if(i===1){
        goal=invoke('set_goal',()=>sim.arm.target(action));
        yield emit('goal',pos(goal));
        finger=invoke('format_action',()=>sim.arm.fingers(action[6]));
        yield emit('fingers',finger.map(metric).join(' / '));
      }
      torques();
      if(expand)yield emit('torque',i+'/25 · '+vector(sim.data.ctrl.subarray(0,7))+' N·m');
      invoke('mj_step2',sim.step2);
      sub=i;
      if(expand)yield emit('step',i+'/25 · '+time());
    }
    if(sim.mj.warning())throw Error('MuJoCo warning · '+task+' #'+start+' / '+(clock+1));
    if(!servo){
      touch=invoke('contacts',sim.contacts);
      coarse=Math.max(...peaks);
      yield emit('tail',time()+' · '+t('peak ','峰值 ')+coarse.toFixed(2)+' N·m');
    }
    next=o=invoke('_get_observations',sim.observe);
    trail.push(Array.from(sim.current()));
    yield emit('sense',pos(o.slice(0,3))+' · '+metric(o[7]-o[8]));
    reading=invoke('_check_success',()=>sim.grade(touch));
    reached=reading.success;clock++;
    if(touch.grasp&&!firstGrip)firstGrip=clock;
    yield emit('success',verdict());
  }
  function* tick(){
    input=o;sub=0;peaks.fill(0);history=[];
    measured={};visits=[];reads=[];active=at=raw=action=goal=finger=next=coarse=null;
    yield emit('flat',input.length+' · '+pos(input.slice(0,3)));
    yield* nested('play',play());
    at=active=null;reads=[];
    action=invoke('clip',()=>sim.clip(raw));
    yield emit('clip',vector(action));
    reading=null;
    yield* nested('env.step',step());
    return done();
  }
  function verdict(){
    const {height,success,inside,reach}=reading;
    if(lift)return metric(height)+' · '+fmt(success);
    if(stack)return 'z '+metric(height)+' · A↔B '+fmt(touch.stacked)+' · '+t('held ','夹持 ')+fmt(touch.grasp)+' · '+fmt(success);
    return t('inside ','进入 ')+fmt(inside)+' · r '+fmt(reach)+' · '+fmt(success);
  }
  const checkpoint=()=>!!(lift?firstGrip:firstHigh);
  function detail(){
    const commanded=history.length>0,actual=sim.data;
    return {panda:{clock,sub,key,phase,at,path:visits,reached,done:done(),found:checkpoint(),
      input,active,reads,measured,raw,action,goal,finger,trail,touch,reading,firstGrip,firstHigh,firstRelease,
      next,opening:sim.opening(),point:Array.from(sim.current()),hand:Array.from(sim.eef()),
      target:Array.from(sim.target()),baseRotation:sim.baseRotation(),history,torque:commanded?sim.arm.torque.slice():null,
      ctrl:commanded?actual.ctrl.slice():null,peaks:commanded?peaks:null,coarse,
      bias:commanded?sim.arm.bias.slice():null,posture:commanded?sim.arm.posture.slice():null,
      angles:actual.qpos.slice(0,7),q:actual.qpos.slice(7,9)}};
  }
  function readout(){
    return [[t('Centre height','中心高度'),metric(sim.current()[2])],
      stack?[t('A touches B','两块接触'),touch.stacked?t('Yes','是'):t('No','否')]:
      lift?[t('Pass above','需高于'),'840 mm']:
      [t('Grip distance','夹持点距离'),reading?metric(reading.distance):'–'],
      [t('Decisions','决策步'),clock+' / 500']];
  }
  const result=()=>done()?{task,seed:start,steps:clock,success:reached,firstGrip,firstHigh,firstRelease,
    branches,final:Array.from(o),reading,version:code.version,fallbacks:sim.arm.fallbacks}:null;
  const diagnostic=compare?{sim,spans:code.spans,
    inspect:()=>({key,at,reads,o,input,raw,action,clock,sub,measured,history,touch,reading}),
    probe(input){
      const flags={};
      code.start(input);
      for(;;){
        const [name,x]=code.next();
        if(name==='high'||name==='release')flags[name]=x[0];
        if(name==='action')return [x,sim.clip(x),flags];
      }
    }
  }:undefined;
  return {dt:.05,get mj(){return sim.mj},get model(){return sim.model},get data(){return sim.data},
    get visual(){return sim.visual},tick,reset,detail,time,readout,result,diagnostic,checkpoint,
    lines,guide,raw:code.text,source:code.source,language:'Python',
    camera:{family:'rs-golf',task,zh},dispose:code.destroy};
}
