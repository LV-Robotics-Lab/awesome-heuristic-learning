import {invoke} from '../calls.js';
import {conditions} from './trials.js?v=swap1';
import {dynamics,reader} from './engine.js';
import {camera} from './camera.js';
import {Scene} from './scene.js?v=swap1';
import {controller} from './controller.js?v=swap1';
import {holdout,program} from './arms.js';

const mm=x=>(x*1000).toFixed(1);
export async function start(options,signal,t){
  const {task,revision}=options,{reactive,shifted,paired}=conditions(options);
  let seed=options.seed;
  const read=reader(signal);
  const [sim,code,lookup]=await Promise.all([dynamics(task,read),
    paired?program(revision,signal).then(p=>controller(task,read,signal,p)):controller(task,read,signal),
    paired?holdout(signal):null]);
  let layout=paired?await lookup(seed):null;
  const eye=paired?null:camera(sim),scene=new Scene(sim,task,code,reactive);
  const {data:d}=sim;
  let phase,image,fresh,rgbAt,observation,visits,target,holding,detector,stage,reading;
  let hand=null;
  function reset(){
    hand=null;
    scene.reset(seed,shifted,layout);
    image=observation=target=detector=reading=null;
    fresh=false;rgbAt=-1;holding=0;visits=[];
    phase='program';stage='';
  }
  reset();
  function* drive(){
    let frame=null;
    while(phase==='program'){
      const [kind,args,lines]=invoke('resume',()=>code.pull(frame));
      visits.push(...lines);frame=null;stage=kind;
      if(kind==='stop'){
        hand=null;
        phase=task==='tracking'&&scene.tick<1600?'waiting':'settle';
        yield {kind:'stop',value:scene.tick+' × 20 ms'};
      }else if(kind==='look'){
        scene.observe();
        image=frame=layout?invoke('holdout.rgb',()=>layout.image.slice()):invoke('head.rgb',()=>eye.observe());
        fresh=true;rgbAt=scene.times.at(-1);
        detector=reading=observation=null;
        yield {kind,value:'#'+scene.times.length+' · '+rgbAt.toFixed(2)+' s'};
      }else if(kind==='pts'){
        observation=args;
        yield {kind,value:args.join(' · ')+' px'};
      }else if(kind==='loc'){
        reading=args;
        const [n,x,y]=args;
        yield {kind,value:n+' px · ['+mm(x)+', '+mm(y)+'] mm'};
      }else if(kind==='detect'){
        const [ok,steady,x,y]=args;
        const moved=reading?.[0]>=80&&x!==null?Math.hypot(reading[1]-x,reading[2]-y):null;
        detector={ok,steady,moved};
        yield {kind,value:(moved===null?'–':mm(moved)+' mm')+' · '+steady+' / 5 · '+(ok?'True':'False')};
      }else if(kind==='arm'){
        const [letter,side,x]=args;
        hand={letter:'JEPA'[letter],side,segment:0,x};
        yield {kind,value:hand.letter+' · '+(side>0?t('Right','右臂'):t('Left','左臂'))+
          (x===null?'':' · x = '+mm(x)+' mm')};
      }else if(kind==='ik'){
        yield {kind,value:'q[0] '+args[0].toFixed(3)+' rad · '+mm(args[6])+' mm'};
      }else if(kind==='go'){
        const [duration,hold,offset]=args;
        if(hand){
          if((offset===7)!==(hand.side>0)||hand.segment===8)throw Error('PiPER arm mismatch');
          hand.segment++;
        }
        yield {kind,value:(offset?t('Right','右臂'):t('Left','左臂'))+' · '+duration+' + '+hold};
      }else if(kind==='act'){
        if(reactive&&scene.tick>=1600){
          stage='stop';phase='settle';scene.error='tracking horizon';
          yield {kind:'stop',value:t('Timeout','超时')};
          break;
        }
        target=args;
        yield {kind,value:'L[0] '+target[0].toFixed(3)+' · R[0] '+target[7].toFixed(3)};
        return;
      }else throw Error('Unknown controller event');
    }
    target=reactive?scene.home:d.ctrl.slice();
    stage='hold';
    yield {kind:'hold',value:phase==='settle'?holding+1+' / 25':scene.tick+1+' / 1600'};
  }
  function* tick(){
    if(scene.ok!==null)return true;
    visits=[];
    yield* drive();
    stage='ctrl';invoke('Scene.apply',()=>scene.apply(target));
    yield {kind:'ctrl',value:'L '+mm(d.ctrl[6])+' · R '+mm(d.ctrl[13])+' mm'};
    stage='step';invoke('Scene.step',()=>scene.advance());
    yield {kind:'step',value:d.time.toFixed(3)+' s'};
    stage='judge';invoke('judge',()=>scene.judge());
    yield {kind:'judge',value:scene.max.map(mm).join(' · ')+' mm'};
    if(phase==='waiting'&&scene.tick>=1600)phase='settle';
    else if(phase==='settle'){
      holding++;
      if(holding%5===0){
        stage='check';
        const pass=invoke('terminal',()=>scene.hold());
        yield {kind:'check',value:scene.holds.length+' / 5 · '+(pass?'True':'False')};
      }
      if(holding===25){
        stage='verdict';
        const pass=invoke('pass_trial',()=>scene.verdict());
        yield {kind:'verdict',value:pass?'True':'False'};
        return true;
      }
    }
    return false;
  }
  function detail(){
    const pixels=fresh?image:null;
    fresh=false;
    return {piper:{hand:hand&&{...hand},pixels,rgbAt,observation,reading,detector,stage,visits,
      task,pressure:scene.pressure,frames:scene.times.length,tick:scene.tick,
      triggers:scene.triggers.slice(),cycles:scene.cycles.map(row=>row.slice()),
      holds:scene.holds.slice(),error:scene.error,pass:scene.ok}};
  }
  function readout(){
    const final=scene.ok===null?null:[t('Result','结果'),scene.ok?t('Pass','通过'):t('Miss','未通过')];
    const observed=[t('Images','图像'),scene.times.length];
    const u=scene.metrics();
    if(task==='tracking')return [[t('J error','J 偏差'),u.error_mm.J.toFixed(2)+' mm'],
      [t('Checks','恢复通过'),scene.cycles.filter(([lift,n])=>lift&&n===4).length+' / 4'],final||observed];
    if(task==='jepa')return [[t('Aligned','对齐'),u.aligned+' / 4'],
      [t('Max gap','最大偏差'),Math.max(...Object.values(u.error_mm)).toFixed(2)+' mm'],final||observed];
    if(task==='cube')return [[t('Turn','转角'),u.turn_deg.toFixed(1)+'°'],
      [t('Dual grip','双爪夹过'),scene.dual?'✓':'–'],final||observed];
    return [[t('In cup','入杯'),Object.values(u.in_cup).filter(Boolean).length+' / 2'],
      [t('Min lift','较低峰值'),mm(Math.min(...scene.max))+' mm'],final||observed];
  }
  return {sim,scene,code,tick,reset,readout,detail,
    async setLayout(key){
      if(!lookup||scene.ok===null)throw Error('Finish the current arrangement first');
      layout=await lookup(key);seed=key;reset();
    },
    dispose(){eye?.dispose();code.dispose()},get image(){return image}};
}
