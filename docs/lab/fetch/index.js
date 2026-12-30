import {invoke,nested,entered} from '../calls.js';
import {controller} from './controller.js';
import {world} from './world.js';
import {paired} from './paired.js';
import {tasks,settings} from './settings.js';
import {script,mm,vector} from './trace.js';

export async function load({mj,zh=false,options=settings(new URLSearchParams()),
  signal=new AbortController().signal,compare=false}){
  const t=(en,cn)=>zh?cn:en;
  const {task}=options,config=tasks[task],single=options.revision==='single';
  if(single&&task!=='slide')throw Error('Only FetchSlide has a paired ablation');
  const [sim,code]=await Promise.all([world(mj,task,signal,options.local),controller(signal,compare,single)]);
  const {lines,guide,emit}=script(task,t,single);
  let index,revision,clock,first,hits,reward,reading,phase,at,path,initial,current,found,phases,trail;
  function reset(seed){
    const params=seed?.revision!=null?seed:options;
    const {layout,revision:rev}=params;
    if((single?rev!=='single'||!paired.includes(layout):!Object.hasOwn(config.versions,rev))||!Number.isInteger(layout)||layout<1||layout>config.count)
      throw Error('Invalid Fetch trial');
    index=layout-1;revision=String(rev);
    sim.reset(layout);code.restart(task,single?8:Number(revision));
    clock=hits=reward=0;first=-1;phase='ready';at=null;path=[];found=false;phases=[];
    initial=current=sim.observe();reading=sim.grade(initial);trail=[Array.from(initial.achieved_goal)];
  }
  reset();
  function* marker(event){yield event}
  function* control(obs){
    code.begin(obs);
    for(;;){
      const [line,values,action,stack,calls,visited]=code.next();
      for(const chain of calls)entered(chain.join(' › '));
      path.push(...visited);at=line||null;
      if(line===0){
        if(phases.at(-1)?.[1]!==action)phases.push([clock+1,action]);
        return values;
      }
      if([16,17,205,206,237,279].includes(line))phase=action;
      if([17,206,237,279].includes(line)&&['tap','strike','push','brake','grip'].includes(action))found=true;
      const event=emit(line,values,action);
      // The path comes from the currently suspended gi_yieldfrom chain in Python.
      yield* nested(stack.join(' › '),marker(event));
    }
  }
  function* setAction(action){
    const ctrl=invoke('clip_and_scale',()=>sim.prepare(action));
    yield emit('clip',vector(ctrl.slice(0,3),1000)+' mm');
    const fingers=invoke('ctrl_set_action',()=>sim.fingers(ctrl));
    yield emit('finger',fingers.length?vector(fingers):t('Locked','固定'));
    const target=invoke('mocap_set_action',()=>sim.mocap(ctrl));
    yield emit('target',vector(target,1000)+' mm');
  }
  function* step(action){
    yield* nested('_set_action',setAction(action));
    invoke('_mujoco_step',sim.advance);
    invoke('_step_callback',sim.callback);
    yield emit('physics','20 × 2 ms · '+sim.data.ncon+t(' contacts',' 个接触'));
    current=invoke('_get_obs',sim.observe);
    trail.push(Array.from(current.achieved_goal));
    yield emit('sense',vector(current.achieved_goal,1000)+' mm');
    reading=invoke('goal_distance',()=>sim.grade(current));
    reward+=reading.reward;clock++;
    if(reading.success){hits++;if(first<0)first=clock}
    yield emit('success',mm(reading.gap)+' · '+String(reading.success)+' · Σ '+reward);
  }
  function* tick(){
    path=[];at=null;
    yield emit('observe',vector(current.achieved_goal,1000)+' mm');
    const action=yield* control(current);
    yield* nested('env.step',step(action));
    return clock>=50;
  }
  function result(){
    if(clock!==50)return null;
    return {task,version:single?revision:Number(revision),seed:config.seed+index,steps:clock,reward,first,hit_steps:hits,
      ever:+(hits>0),final:+reading.success,distance:reading.gap,phases,goal:Array.from(initial.desired_goal),
      initial:Array.from(initial.observation),observation:Array.from(current.observation)};
  }
  const readout=()=>[[t('Goal gap','目标距离'),mm(reading.gap)],[t('First hit','首次达标'),first<0?'–':String(first)],
    clock===50?[t('Last step','末步结果'),reading.success?t('Pass','成功'):t('Miss','未达标')]:
      [t('Decision','决策'),clock+' / 50']];
  const detail=()=>({fetch:{clock,phase,path,at,found,ok:reading.success,hits,
    trail,goal:Array.from(current.desired_goal),point:Array.from(current.achieved_goal)}});
  const time=()=>Math.max(0,sim.data.time-sim.model.opt.timestep*200).toFixed(3)+' s';
  return {dt:.04,model:sim.model,data:sim.data,tick,reset,readout,result,detail,time,
    checkpoint:()=>found||clock===50,source:code.source,raw:code.raw,language:'Python',
    lines,guide,camera:{task,zh,goal:Array.from(initial.desired_goal)},
    dispose(){code.destroy();sim.close()}};
}
