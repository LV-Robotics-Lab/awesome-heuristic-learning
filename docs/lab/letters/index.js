import {invoke} from '../calls.js';
import {assets,world,source} from './world.js';
import {camera} from './camera.js';
import {python,controller} from './control.js';
import {settings,modes,layouts} from './trials.js';
import {listing} from './guide.js';

export async function load({options=settings(new URLSearchParams()),zh=false,signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const [bundle,py]=await Promise.all([assets(signal),python(signal)]);
  signal.throwIfAborted();
  const sim=world(bundle),sensor=camera(sim,bundle),code=controller(sim,bundle,py);
  const detail=options.revision!=='plain';
  const text=listing(bundle.formatted,t,detail);
  const {indices}=text;
  const phases=zh?['悬停','夹取','抬升','移送','松开','回升','归位']:['Over','Grip','Lift','Carry','Open','Rise','Home'];
  let cycles,images,stage,line,visits,focus,moves,seen,exposure,captured,pending;
  let previous,plan,sent,applied,touch,lock,hooks,floor,clash,result;
  function reset(next){
    if(next&&typeof next==='object'&&next.revision===options.revision)options=next;
    const {task,layout}=options;
    if(!modes.includes(task)||!layouts.includes(layout))throw Error('Unknown Foreloop trial');
    previous=code.reset(layout,task,detail);
    cycles=images=floor=clash=0;
    stage='';line=focus=plan=sent=applied=touch=lock=result=captured=exposure=null;
    visits=hooks=[];moves=[null,null];seen=[null,null,null,null];pending=false;
  }
  reset();
  function event(key,value,hold=0){
    stage=key;line=indices[key];
    if(!Number.isInteger(key)){focus=null;visits=[]}
    return {line,value,hold};
  }
  const gaps=values=>values.map(v=>(70*v).toFixed(1)).join(' · ')+' mm';
  function* tick(){
    if(result)return true;
    const rgb=invoke('Studio.draw_scene',sensor.draw);
    exposure=invoke('resize',()=>code.resize(rgb));
    captured=cycles;pending=true;images++;
    plan=null;
    yield event('image','#'+images+' · 224 × 224',.018);
    let path=[];
    for(;;){
      const [n,value,events,sourceLine,span,motion,estimates]=code.resume(detail);
      moves=motion;seen=estimates;
      path=path.concat(events);visits=path;
      focus={line:sourceLine,span};
      if(n===75){
        plan=value;
        yield event(n,'16 × 14 · float32',.012);
        break;
      }
      if(!detail)throw Error('Unexpected suspended call');
      yield event(n,value);
    }
    for(let i=0;i<16;i++){
      sent=plan[i];
      yield event('send','#'+(cycles+1)+' · '+gaps([sent[6],sent[13]]),.012);
      const out=code.step();
      if(out[0]!==cycles+1||code.steps!==36+24*out[0])throw Error('Actuation clock mismatch');
      [cycles,applied,touch,lock,hooks,floor,clash]=out;
      const hit=hooks.at(-1)?.[0]===cycles;
      yield event('step','#'+cycles+' · '+(hit?hooks.at(-1)[1]+' · ':'')+gaps(applied),.048);
    }
    previous=invoke('copy',code.remember);
    yield event('last',gaps([previous[6],previous[13]]));
    if(cycles<800)return false;
    result=code.score();
    yield event('score','strict '+result.strict+' · precise '+result.precise);
    return true;
  }
  function report(){
    const pixels=pending?exposure:null;pending=false;
    return {letters:{cycles,images,captured,pixels,stage,visits,focus,moves,seen,sent,applied,touch,lock,
      hooks,floor,clash,previous,plan:stage===75?plan:null,result}};
  }
  const arm=([j,k])=>k<0?t('Wait','等待'):k===6?phases[k]:'JEPA'[j]+' · '+phases[k];
  const verdict=value=>value?t('Pass','通过'):t('Miss','未通过');
  function readout(){
    if(result)return [[t('Strict','严格'),verdict(result.strict)],[t('Fine','精细'),verdict(result.precise)],
      [t('Done','完成'),result.done+'/4']];
    return [[t('Left','左臂'),moves[0]?arm(moves[0]):'—'],[t('Right','右臂'),moves[1]?arm(moves[1]):'—'],
      [t('Command','指令'),cycles+'/800']];
  }
  return {
    ...text,raw:bundle.compact,language:'Python',source,dt:.06,paceByEvent:true,
    model:sim.m,data:sim.d,visual:sim.visual,mj:sim.renderer,
    camera:{eye:[0,-.827,1.062],target:[0,.016,.164],fit:1.32,fov:41,
      letterGoals:Array.from({length:4},(_,i)=>[.112*i-.168,-.1])},
    reset,tick,readout,detail:report,time:()=>(cycles*.06).toFixed(2)+' s',
    checkpoint:()=>hooks.length>0,result:()=>result,
    audit:()=>({cycles,stage,line,focus,moves,seen,images,captured,previous,plan,exposure,
      sent,applied,lock,touch,hooks,steps:code.steps,samples:sensor.samples}),
    dispose(){sensor.dispose();code.dispose();sim.dispose()}
  };
}
