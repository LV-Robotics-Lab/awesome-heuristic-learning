import {cell,actionAt} from './planner.js';

const pair=([x,v])=>x.toFixed(5)+'   '+v.toFixed(5);
function* mountain(env,variant) {
  const [x,v]=env.state.map(Math.fround);
  yield {line:0,value:pair([x,v])};
  let u;
  if(variant==='improved'){
    const [i,j]=cell(x,v);
    yield {line:1,value:'i = '+i+', j = '+j};
    const k=Math.min(env.steps,199);
    yield {line:2,value:'t = '+k};
    u=actionAt(k,i,j);
    yield {line:3,value:'u = '+u};
  }else{
    u=v>=0?2:0;
    yield {line:1,value:'u = '+u};
  }
  env.step(u);
  yield {line:variant==='improved'?4:2,value:pair(env.state)};
}

function* cart(env,variant) {
  const [x,v,a,w]=env.state.map(Math.fround);
  yield {line:0,value:pair([x,v])+'   '+pair([a,w])};
  let guard=false;
  if(variant==='improved'){
    const safe=Math.abs(a)<.03&&Math.abs(w)<.2;
    yield {line:1,value:String(safe)};
    guard=Math.abs(x)>1&&safe;
    yield {line:2,value:String(guard)};
    if(!guard)yield {line:4,value:'balance'};
  }
  const score=guard?x+.6*v:a+.35*w+.05*x+.02*v;
  if(!guard)yield {line:variant==='initial'?1:5,value:score.toFixed(7)};
  const u=+(guard?score<=0:score>0);
  yield {line:variant==='initial'?2:guard?3:6,value:u?'+10 N':'−10 N'};
  env.step(u);
  yield {line:variant==='initial'?3:7,value:pair(env.state)};
}

export function* tick(env,variant){
  if(env.key==='mountain')yield* mountain(env,variant);
  else yield* cart(env,variant);
  return env.done;
}
