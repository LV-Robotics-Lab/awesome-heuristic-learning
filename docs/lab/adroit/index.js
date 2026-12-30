import {invoke,nested} from '../calls.js';
import {controller} from './controller.js';
import {world} from './world.js';
import {tasks,settings} from './settings.js';
import {script,display} from './trace.js';

const mm=d=>(1000*d).toFixed(1)+' mm';
const coords=xyz=>'['+Array.from(xyz,v=>(1000*v).toFixed(1)).join(', ')+'] mm';
export async function load({mj,zh=false,options=settings(new URLSearchParams()),
  signal=new AbortController().signal,compare=false}){
  const t=(en,cn)=>zh?cn:en;
  const {task}=options,ball=task==='relocate',config=tasks[task];
  const pulse=!ball&&options.revision==='pulse';
  const [sim,code]=await Promise.all([world(mj,task,signal),controller(pulse?'pulse':task,signal,compare)]);
  const {lines,guide,emit}=script(ball,t,pulse);
  let start,index,revision,clock,first,hits,score,reading,stage,at,path,initial,final;
  function reset(value){
    const {layout,revision:rev}=value?.revision?value:options;
    if((rev==='pulse')!==pulse||!Object.hasOwn(config.versions,rev)||!Number.isInteger(layout)||layout<1||layout>64)throw Error('Invalid trial');
    index=layout-1;revision=rev;
    sim.reset(layout);code.restart(revision);
    clock=hits=score=0;first=start=-1;stage='reach';at=null;path=[];
    reading=sim.grade();initial=sim.observe();final=initial;
  }
  reset();
  const checkpoint=()=>ball?start>=0&&clock>=start+45:clock>=(pulse?115:56);
  function* runPolicy(obs){
    let lifting=false;
    path=[];at=null;
    code.begin(obs,clock);
    for(;;){
      const [n,values,visited,span]=code.next();
      path.push(...visited);at=span?{line:2,span}:n||null;
      if(ball){
        if(n===26){start=values[0];stage='lower'}
        if(n===36&&!lifting)stage='close';
        if(n===30){lifting=true;stage='lift'}
        if(n===39)stage='soften';
      }else if(pulse&&n===1){
        const [,grip,lift,swing]=values;
        stage=swing>=.5?'swing':lift>=.5?'lift':grip>=.5?'close':'reach';
      }else if(n===24)stage='close';else if(n===27)stage='swing';
      yield emit(n,display(n,values,t));
      if(!n)return values;
    }
  }
  function* step(action){
    const a=invoke('float32.clip',()=>sim.command(action));
    const clipped=action.filter(x=>Math.abs(Math.fround(x))>1).length;
    yield emit('clip',clipped+' / '+a.length+t(' clipped',' 项已裁剪'));
    const ctrl=invoke('scale',()=>sim.scale(a));
    yield emit('scale',ctrl[0].toFixed(4)+' · '+ctrl[1].toFixed(4));
    invoke('do_simulation',sim.physics);
    yield emit('physics','5 × 2 ms · '+sim.data.ncon+t(' contacts',' 个接触'));
    final=invoke('_get_obs',sim.observe);
    reading=invoke('dense_reward',sim.grade);
    score+=reading.reward;
    yield emit('reward',reading.reward.toFixed(3)+' · Σ '+score.toFixed(1));
    clock++;
    if(reading.success){hits++;if(first<0)first=clock}
    yield emit('success',mm(reading.gap)+' · '+String(reading.success));
  }
  function* tick(){
    path=[];at=null;
    // The previous step's returned observation is the sole input to this call.
    const obs=final;
    yield emit('observe',pulse?'t = '+clock+' · '+mm(obs.at(-2)):ball?coords(obs.slice(-9,-6)):coords(obs.slice(-4,-1)));
    const a=yield* nested(pulse?'f':ball?'Relocate.__call__':'Hammer.__call__',runPolicy(obs));
    yield* nested('env.step',step(a));
    return clock>=200;
  }
  function result(){
    if(clock!==200)return null;
    return {task,mode:revision,seed:config.seed+index,return:score,first,success_steps:hits,last:+reading.success,
      over25:+(hits>25),initial:Array.from(initial),final:Array.from(final)};
  }
  function readout(){
    return [[ball?t('Ball gap','球心偏差'):t('Nail gap','钉子偏差'),mm(reading.gap)],
      [t('First hit','首次成功'),first<0?'–':String(first)],
      clock===200?[t('Last step','末步结果'),reading.success?t('Pass','成功'):t('Miss','未达标')]:
        [t('Decision','决策'),clock+' / 200']];
  }
  const detail=()=>({adroit:{clock,stage,path,at,jumpReady:checkpoint(),ok:reading.success,hits,gap:reading.gap,
    goal:Array.from(sim.goal()),point:Array.from(sim.moving())}});
  return {dt:.01,model:sim.model,data:sim.data,tick,reset,readout,result,detail,
    checkpoint,source:code.source,raw:code.raw,language:'Python',
    lines,guide,camera:{ball,goal:Array.from(sim.goal())},
    dispose(){code.destroy();sim.close()}};
}
