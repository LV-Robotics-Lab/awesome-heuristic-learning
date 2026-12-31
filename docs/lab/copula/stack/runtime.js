// Camera readback and display share the author's WebGL scene. Keep both
// on the browser's page thread, including the 2 ms controller and physics.
import {Runner} from '../../runner.js?v=traffic1';
import {physics} from '../../solve/index.js';
import {file} from '../starts.js';
import {PlaygroundView} from './live/letter-hand.js';
import {createTask} from './task.js';
import {origin} from './cases.js';
import manifest from './manifest.js';

export async function sourceFor(name,signal){
  const hash=manifest.originals[name];
  if(!hash)throw Error('Unknown letters module');
  const data=await file('stack/original/'+name,hash,signal);
  return {raw:new TextDecoder().decode(data),source:origin.replace('/tree/','/blob/')+'/src/'+name,filename:name};
}
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
export async function load({view,options,t,signal,render,fail,mount}){
  const canvas=document.createElement('canvas');
  canvas.className='robot-view stack-scene';
  canvas.setAttribute('aria-label',t('Two PiPER arms. Drag a letter, orbit on the table or zoom.','两台 PiPER 机械臂。可拖动字母、拖动桌面调整视角或缩放。'));
  view.prepend(canvas);
  const [mj,original]=await Promise.all([
    physics(signal),sourceFor(options.single?'agent.min.js':'letter-recovery.js',signal)
  ]);
  signal.throwIfAborted();
  let task,runner,raf,closed=false,busy=false;
  const selected=name=>{view.dataset.camera=name;mount.cameraButton()};
  const visual=new PlaygroundView(canvas,()=>selected('orbit'));
  const frame=name=>{visual.frame(name);visual.dirty=true;selected(name)};
  const cleanup=()=>{
    if(closed)return;
    closed=true;
    cancelAnimationFrame(raf);
    runner?.clear();task?.dispose();
    visual.dispose();
  };
  try{
    await visual.ready;signal.throwIfAborted();
    task=createTask(mj,visual,options,t,original);
    runner=new Runner(task);
    frame('close');
  }catch(e){cleanup();throw e}
  const state=()=>runner.state();
  const emit=(extra={})=>{if(!closed&&!signal.aborted)render({...state(),...extra})};
  function endTick(){
    if(runner.it&&!runner.done)while(runner.next()){}
  }
  function beforeHand(){
    // A gesture can begin between two traced lines. Finish the in-flight
    // physical sample once before taking over, never act on an old image.
    endTick();
    if(runner.done)runner.clear();
    task.intervene();
  }
  visual.beforeHand=beforeHand;
  visual.onSlide=()=>{endTick();task.intervene()};
  visual.translateDrop=message=>t(message,message.replace(' on ',' 叠在 ').replace('Move ','移动 '));
  visual.onBusy=message=>mount.notice(t(message,message.replace('The robot is holding ','夹爪正夹着 ')));
  function handSteps(n){
    while(n-->0&&task.sim.hand&&!runner.done){
      while(runner.next()){}
    }
    emit();
  }
  visual.settleHand=()=>handSteps(540);
  let prev=0,stopAt=0;
  function draw(now){
    if(closed||signal.aborted)return;
    try{
      if(task.sim.hand&&!busy&&!document.hidden){
        // Match the author’s pointer behavior while paused and after completion.
        const n=Math.max(1,Math.min(40,Math.round((now-(prev||now))*.5)));
        handSteps(n);
      }
      prev=now;
      if(!busy)visual.draw();
    }catch(e){fail(e);return}
    raf=requestAnimationFrame(draw);
  }
  async function until(action){
    const stop=action==='checkpoint',target=stopAt;stopAt=0;
    let lastDraw=0;
    busy=true;
    canvas.style.pointerEvents='none';
    try{
      let hit=false;
      do{
        const start=performance.now();
        while(!runner.done&&!hit&&performance.now()-start<26){
          runner.step();
          if(stop&&(target?task.sim.count===target&&runner.event?.key==='sample':runner.event?.mark))hit=true;
        }
        if(hit||runner.done)break;
        if(start-lastDraw>175){emit();lastDraw=start}
        await nextFrame();
      }while(!closed&&!signal.aborted);
    }finally{
      busy=false;
      canvas.style.pointerEvents='';
    }
    emit(stop?{checkpoint:true}:{finished:true});
  }
  function run(action,seconds,mode){
    if(closed||busy)return;
    try{
      if(action==='restack'&&runner.done&&task.sim.success){
        const j=task.sim.word.length-1;
        runner.clear();
        task.shortDrop(j,j-1);
        emit();
        return;
      }
      if(action==='reset'){
        runner.reset();
        emit({reset:true});
        return;
      }
      if(action==='finish'||action==='checkpoint'){
        if(task.sim.hand&&!task.sim.hand.open)task.sim.hand.release();
        until(action).catch(fail);return;
      }
      if(action==='step')runner.step();
      if(action==='advance'&&!task.sim.hand)runner.advance(seconds,mode);
      emit();
    }catch(e){fail(e)}
  }
  const stage={task,run,state,frame,sourceFor,through(tick){stopAt=tick},home:()=>frame('close'),
    pose(){visual.draw()},destroy:cleanup,get busy(){return busy}};
  mount.bind(stage);
  raf=requestAnimationFrame(draw);
  return stage;
}
