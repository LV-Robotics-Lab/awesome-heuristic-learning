import {invoke,nested} from '../calls.js';
// Browser implementation of checks.py::paired in five-demos-mujoco.
// Each condition starts from the same disturbed scene. Only B turns pushes off.
// Commands recorded inside B exist solely for C. A and B always run the policy.
import {Table} from './world.js?v=paths';
import {episode} from './policy.js?v=paths';

export function finish(world,actions){
  try{
    for(const _ of actions){/* run the full control loop */}
    return {...world.result,events:world.events.map(e=>[+e.start.toFixed(3),e.name]),draws:world.cursor};
  }finally{world.destroy()}
}

function sampleTape(table,tape){
  const move=table.move.bind(table),see=table.see.bind(table);
  table.move=function*(line,...args){
    tape.push(structuredClone(args));
    return yield* move(line,...args);
  };
  table.see=function*(line,k){
    const batch=see(line,k);
    for(;;){
      const observation=batch.next();
      if(observation.done)return observation.value;
      // Record the cost of one 4 ms sample. Never put its value on the tape.
      tape.push(null);
      yield observation.value;
    }
  };
}

// This is not an animation or a state trace. The table integrates every step,
// including the two forces applied at A's times and every missed grasp.
export function* replay(table,tape,t=(en)=>en){
  let index=0;
  for(const args of tape){
    yield {line:0,value:++index+' / '+tape.length+' · '+(args===null?'None':t('move','移动')),sameTick:true};
    if(args===null){
      invoke('table.step',()=>table.step(2));
      yield {line:1,value:t('4 ms · no measurement','4 ms · 不读取观测'),end:true};
    }else yield* nested('move',table.move(2,...args));
  }
  for(let i=0;i<120;i++){
    invoke('table.step',()=>table.step(2));
    yield {line:3,value:(i+1)+' / 120 · '+table.data.time.toFixed(3)+' s',sameTick:i===119};
  }
  const result=invoke('table.judge',()=>table.judge());
  yield {line:4,value:result.ok?t('Pass','通过'):result.fail[0],end:true,final:true};
}

export function prepared(mj,spec){
  const make=()=>new Table(mj,spec,'revised');
  const a=make();
  let scheduled;
  try{
    for(const _ of episode(a,8)){}
    if(a.events.length!==2)throw Error('Expected two pushes');
    scheduled=spec.pushes.map(([name,_,sign,power],i)=>[name,a.events[i].start,sign,power]);
  }catch(error){a.destroy();throw error}
  const feedback={...a.result,events:a.events.map(e=>[+e.start.toFixed(3),e.name]),draws:a.cursor};
  a.destroy();
  const b=make(),tape=[];
  b.task='jepa';
  sampleTape(b,tape);
  const clean=finish(b,episode(b,8));
  const c=new Table(mj,{...spec,pushes:scheduled},'revised');
  return {feedback,clean,c,tape};
}
export function paired(mj,spec){
  const {feedback,clean,c,tape}=prepared(mj,spec);
  const playback=finish(c,replay(c,tape));
  if(playback.draws||playback.moves!==clean.moves||playback.sim_s!==clean.sim_s||
    playback.events.length!==2||playback.events.some(([time,k],i)=>
      Math.abs(time-feedback.events[i][0])>.0041||k!==feedback.events[i][1]))throw Error('Paired timing mismatch');
  return {feedback,clean,replay:playback};
}
