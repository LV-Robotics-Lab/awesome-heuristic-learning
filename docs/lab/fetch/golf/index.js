import {invoke,nested,entered} from '../../calls.js';
import {vector} from '../trace.js';
import {settings} from './settings.js?v=panda1';
import {setup} from './controller.js?v=e1890acd';
import {script,valueOf} from './trace.js';

export async function load({options=settings(new URLSearchParams()),zh=false,compare=false,
  signal=new AbortController().signal}={}){
  if(options.task?.startsWith('rs-'))return (await import('../../rs-golf/index.js')).load({options,zh,compare,signal});
  if(options.task?.startsWith('mw-'))return (await import('../../mw-golf/index.js?v=e1890acd')).load({options,zh,compare,signal});
  const t=(en,cn)=>zh?cn:en;
  const {task,tag,seed}=options,hand=task==='hand',pick=task==='pick';
  const {sim,code}=await setup(options,signal,compare);
  const {lines,guide,emit,distance}=script(tag,t);
  const {limit}=sim;
  let start,clock,hits,first,o,reading,trail,phase,at,visits,selected,joint,found,branches;
  function reset(arg){
    start=arg?.seed??seed;
    sim.reset(start);
    code.restart();
    clock=hits=0;first=-1;at=selected=joint=null;visits=[];
    found=false;branches=[];
    phase='ready';o=sim.observe();reading=sim.grade(o);trail=[Array.from(o.slice(0,3))];
  }
  reset();
  function* marker(row){yield row}
  function phaseOf(name){
    if(phase!==name){phase=name;branches.push([clock+1,name])}
    if(task==='slide'?name==='strike':task==='push'?name==='push':
       hand?name==='hold'&&branches.some(([,v])=>v==='turn'):
       pick?name==='carry'&&branches.some(([,v])=>v==='approach'):false)found=true;
  }
  function* policy(){
    code.begin(o);
    for(;;){
      const [key,v,index,fn,calls]=code.next();
      for(const name of calls)entered(fn+' › '+name);
      const [line,lo,hi]=code.spans[key];
      at={line,span:[lo,hi]};visits.push(line);
      if(key==='action'&&task==='reach')phaseOf('reach');
      if(key==='which')phaseOf(v[0]?'carry':'approach');
      if(key==='aligned')phaseOf(v[0]?'push':'align');
      if(key==='k')phaseOf(v[0]?'strike':'align');
      if(key==='S'){selected=v;joint=null}
      if(key==='joint')joint=index[0];
      if(key==='settle')phaseOf(v[0]?'hold':'turn');
      yield* nested(fn,marker(emit(key,valueOf(key,v,index[0]))));
      if(key==='action')return v;
    }
  }
  function* step(raw){
    const a=invoke('clip',()=>sim.clip(raw));
    yield emit('clip',valueOf('clip',a));
    const target=invoke('_set_action',()=>sim.control(a));
    yield emit('target',hand?vector(target.slice(0,3))+' rad':vector(target,1000)+' mm');
    invoke('_mujoco_step',sim.advance);
    yield emit('physics','20 × 2 ms · '+(sim.data.time-.4).toFixed(3)+' s');
    o=invoke('_get_obs',sim.observe);
    trail.push(Array.from(o.slice(0,3)));
    yield emit('sense',hand?vector(o.slice(3,7)):vector(o.slice(0,3),1000)+' mm');
    reading=invoke(hand?'rotation_distance':'goal_distance',()=>sim.grade(o));clock++;
    if(reading.success){hits++;if(first<0)first=clock}
    if(task==='reach'&&reading.success)found=true;
    yield emit('success',distance(reading.gap)+' · '+String(reading.success));
  }
  function* tick(){
    visits=[];at=joint=null;
    yield emit('o',hand?vector(o.slice(3,7)):vector(o.slice(0,3),1000)+' mm');
    const a=yield* policy();
    yield* nested('env.step',step(a));
    return clock>=limit;
  }
  const readout=()=>[[hand?t('Angle error','角度误差'):t('Goal gap','目标距离'),distance(reading.gap)],
    [t('First hit','首次达标'),first<0?'–':String(first)],
    clock===limit?[t('Last step','末步结果'),reading.success?t('Pass','成功'):t('Miss','未达标')]:
      [t('Decision','决策'),clock+' / '+limit]];
  const detail=()=>({fetch:{clock,phase,found,hits,ok:reading.success,at,path:visits,
    trail,goal:Array.from(sim.goal),point:Array.from(o.slice(0,3)),joint,selected}});
  const result=()=>clock<limit?null:{seed:start,task,tag,first,hits,steps:clock,success:reading.success,gap:reading.gap,
    branches,version:code.version,goal:Array.from(sim.goal),final:Array.from(o)};
  const time=()=>(sim.data.time-.4).toFixed(3)+' s';
  return {dt:.04,mj:sim.mj,model:sim.model,data:sim.data,tick,reset,detail,time,readout,result,
    checkpoint:()=>found||clock===limit,lines,guide,raw:code.raw,source:code.source,language:'Python',
    camera:{task,zh,goal:Array.from(sim.goal)},dispose(){code.destroy();sim.close()}};
}
