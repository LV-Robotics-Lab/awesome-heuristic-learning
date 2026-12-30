import {invoke,nested} from '../../calls.js';
import {begin,pages,scales,lines,options,vote,winner} from './core.js';

const show=n=>n.toPrecision(5);
export function fresh(m,rgb){
  return {m,rgb,views:0,applied:0,scores:new Int32Array(100),
    out:new Int8Array(lines*16),pending:new Int8Array(lines*16),
    best:null,delta:0,result:null,line:-1,value:'',published:0,compressed:0,ink:-1};
}

function* look(s,view){
  const e=s.m.e;
  for(let i=0;i<scales.length;i++){
    const n=invoke('e.sample',()=>e.sample(view,i));
    s.width=scales[i];
    yield {line:3,value:scales[i]+' px → '+n+' × '+n};
    const h=invoke('e.witness',()=>e.witness());
    yield {line:4,value:'H[0,0] = '+show(h)};
    const g=invoke('e.accumulate',()=>e.accumulate(i));
    yield {line:5,value:'G[0,0] = '+show(g)};
  }
}
function* publish(s){
  const e=s.m.e;
  const scale=invoke('e.normalize',()=>e.normalize());
  yield {line:6,value:'× '+show(scale)};
  for(let i=0;i<7;i++){
    const g=invoke('e.refine',()=>e.refine());
    yield {line:7,value:(i+1)+' / 7 · G[0,0] = '+show(g)};
  }
  const x=invoke('e.publish',()=>e.publish());
  s.published++;
  yield {line:8,value:'Δv[0] = '+show(x)};
}
function* encode(s){
  const {m}=s,e=m.e,ink=Math.floor(s.views/6),view=s.views%6;
  if(!s.views){
    invoke('begin',()=>begin(m,s.rgb));
    yield {line:0,value:'3 × 32 × 32 · R[0,0] = '+m.pixels[0]};
  }
  if(!view){
    const r=invoke('e.lay',()=>e.lay(ink));
    s.ink=ink;
    yield {line:1,value:'ink '+ink+' · R[16,16] = '+show(r)};
  }
  yield {line:2,value:'view '+(view+1)+' / 6 · '+[0,18,-18][view>>1]+'° · flip = '+(view&1)};
  yield* nested('look',look(s,view));
  yield* nested('publish',publish(s));
  if(view===5){
    const value=invoke('e.compress',()=>e.compress(ink));
    s.compressed++;
    yield {line:9,value:'BF16['+ink+', 0] = '+show(value)};
  }
  s.views++;
  if(s.views===24){
    s.scores.set(m.model.opening);
    yield {line:10,value:'100 × int32 · bias[0] = '+s.scores[0]};
  }
}
function* tally(s){
  const {m,pending:out,scores,applied:p}=s;
  invoke('options',()=>options(m,p,out,invoke));
  yield {line:11,value:'p = '+p+' · q[0] = '+out[0]};
  const before=scores.slice();
  invoke('vote',()=>vote(m.model,p,out,scores));
  s.best=invoke('winner',()=>winner(scores));
  s.delta=scores[s.best]-before[s.best];
  // Keep the previous page's measurements available until the new
  // votes are actually tallied. The inspector may be open while stepping.
  s.pending=s.out;s.out=out;
  s.applied++;
  yield {line:12,value:'#'+s.best+' · '+(s.delta>=0?'+':'')+s.delta+' → '+scores[s.best]};
  if(s.applied===pages){
    s.result=s.best;
    yield {line:13,value:'#'+s.result+' · '+scores[s.result]};
  }
}
export function* predict(s){
  const steps=s.views<24?nested('encode',encode(s)):nested('tally',tally(s));
  for(const op of steps){
    s.line=op.line;s.value=op.value;
    yield op;
  }
  return s.result!==null;
}
export function classify(m,rgb){
  const s=fresh(m,rgb);
  while(s.applied<pages)for(const op of predict(s)){/* consume the same stages as the lab */}
  return s;
}
