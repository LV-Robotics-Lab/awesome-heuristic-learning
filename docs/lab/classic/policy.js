import {thresholdTick} from './threshold.js';
import {invoke,nested} from '../calls.js';
import {observe,height} from './dynamics.js?v=torque';
import {cell,actionAt} from './planner.js';

const pair=([x,v])=>x.toFixed(5)+'   '+v.toFixed(5);
function* mountain(env,variant) {
  const [x,v]=invoke('observe',()=>observe('mountain',env.state));
  yield {line:0,value:pair([x,v])};
  let u;
  if(variant==='improved'){
    const [i,j]=invoke('cell',()=>cell(x,v));
    yield {line:1,value:'i = '+i+', j = '+j};
    const k=Math.min(env.steps,199);
    yield {line:2,value:'t = '+k};
    u=invoke('actionAt',()=>actionAt(k,i,j));
    env.pending=u;
    yield {line:3,value:'u = '+u};
  }else{
    u=v>=0?2:0;
    env.pending=u;
    yield {line:1,value:'u = '+u};
  }
  invoke('env.step',()=>env.step(u));
  yield {line:variant==='improved'?4:2,value:pair(env.state)};
}

function* cart(env,variant) {
  const [x,v,a,w]=invoke('observe',()=>observe('cart',env.state));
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
  const u=env.pending=+(guard?score<=0:score>0);
  yield {line:variant==='initial'?2:guard?3:6,value:u?'+10 N':'−10 N'};
  invoke('env.step',()=>env.step(u));
  yield {line:variant==='initial'?3:7,value:pair(env.state)};
}

function* acroRule(env,variant) {
  const [c,s,d,r,v,w]=invoke('observe',()=>observe('acro',env.state));
  yield {line:0,value:pair([c,s])+'   '+pair([d,r])+'   '+pair([v,w])};
  const a=invoke('Math.atan2',()=>Math.atan2(s,c)),b=invoke('Math.atan2',()=>Math.atan2(r,d));
  yield {line:1,value:pair([a,b])+' rad'};
  const h=invoke('height',()=>height([a,b]));
  yield {line:2,value:h.toFixed(5)};
  let cmd,u;
  if(variant==='initial'){
    cmd=.75*v+w+.5*invoke('Math.sin',()=>Math.sin(a+b));
    yield {line:3,value:cmd.toFixed(5)};
    env.pending=u=cmd>0?2:0;
    yield {line:4,value:(u-1)+' N·m'};
    invoke('env.step',()=>env.step(u));
    yield {line:5,value:invoke('height',()=>height(env.state)).toFixed(5)};
    return;
  }
  if(h>1.25){
    cmd=1.1*invoke('Math.sin',()=>Math.sin(a+b))+.25*(v+w);
    yield {line:3,value:cmd.toFixed(5)};
    if(Math.abs(cmd)<.1)u=1;
  }else{
    cmd=.75*v+1.8*w+.8*invoke('Math.sin',()=>Math.sin(a+b));
    yield {line:4,value:cmd.toFixed(5)};
  }
  if(u===1){
    invoke('env.step',()=>env.step(u));
    yield {line:8,value:invoke('height',()=>height(env.state)).toFixed(5)};
    return;
  }
  const k=env.steps+1, recover=k>140&&h<.2;
  yield {line:5,value:k+'  ·  '+recover};
  if(recover){
    cmd+=.9*invoke('Math.sin',()=>Math.sin(2*Math.PI*(k%9)/9));
    yield {line:6,value:cmd.toFixed(5)};
  }
  u??=cmd>0?2:0;
  env.pending=u;
  yield {line:7,value:(u-1)+' N·m'};
  invoke('env.step',()=>env.step(u));
  yield {line:8,value:invoke('height',()=>height(env.state)).toFixed(5)};
}

function* acroTree(env,tree) {
  const z=invoke('observe',()=>observe('acro',env.state));
  yield {line:0,value:z.map(x=>x.toFixed(3)).join(' ')};
  let n=0;
  yield {line:1,value:'n = 0'};
  while(tree.children_left[n]!==-1){
    const j=tree.feature[n];
    yield {line:2,value:'n = '+n+'  ·  j = '+j};
    const yes=z[j]<=tree.threshold[n];
    yield {line:3,value:z[j].toFixed(6)+' ≤ '+tree.threshold[n].toFixed(6)+'  ·  '+yes};
    n=yes?tree.children_left[n]:tree.children_right[n];
    yield {line:4,value:'n = '+n};
  }
  const votes=tree.value[n];
  yield {line:5,value:votes.map(x=>x.toFixed(4)).join('  ')};
  const high=invoke('Math.max',()=>Math.max(...votes));
  const u=env.pending=tree.classes[invoke('votes.indexOf',()=>votes.indexOf(high))];
  yield {line:6,value:(u-1)+' N·m'};
  invoke('env.step',()=>env.step(u));
  yield {line:7,value:invoke('height',()=>height(env.state)).toFixed(5)};
}

export function* tick(env,variant,tree) {
  if(env.key==='mountain')yield* nested('mountain',mountain(env,variant));
  else if(env.key==='cart')yield* nested('cart',cart(env,variant));
  else if(variant==='treeyeert')yield* thresholdTick(env);
  else if(variant==='tree')yield* nested('acroTree',acroTree(env,tree));
  else yield* nested('acroRule',acroRule(env,variant));
  return env.done;
}
