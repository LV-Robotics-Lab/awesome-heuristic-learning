// Independent enumeration of the permitted actions from each contact state.
// This is an offline oracle. It uses future states to find witnesses.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {loadBox} from '../../../docs/lab/classic/box/physics.js';
import {streamAt,ship} from '../../../docs/lab/classic/box/timing.js';
const [panel,target,cap='256',subset]=process.argv.slice(2);
const limit=Number(cap);
if(!panel||!target||!Number.isInteger(limit)||limit<1)throw Error('branches.mjs panel.csv results.jsonl [leaves] [seed-file]');
const fixed=new Map();
for(const line of readFileSync(panel,'utf8').trim().split(/\r?\n/).slice(1)){
  const [seed,id,,,ok]=line.split(',').map(Number);
  if(id<16)fixed.set(seed,Boolean(ok)||fixed.get(seed)||false);
}
assert.equal(fixed.size,1024);
const selected=subset?new Set(readFileSync(subset,'utf8').trim().split(/\s+/).map(Number)):null;
const site=new URL('../../../docs/lab/classic/box/',import.meta.url);
const bin=readFileSync(new URL('starts.bin',site)),stream=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength);
const kernel=await loadBox(readFileSync(new URL('world.wasm',site)));
const heap=Buffer.from(kernel.memory.buffer);
// This build retains allocator state at the top of memory too.
// Guard the unused pages and reject different memory layouts.
const bytes=384*1024;
const live=heap.subarray(0,bytes),last=heap.subarray(-65536),tail=heap.subarray(bytes,-65536),originalTail=Buffer.from(tail);
const pool=[];
const complete=process.env.FULL_HEAP==='1',image=complete?heap:live;
const audit=process.env.TREES;
const reversed=process.env.ORDER==='reverse';
const {abs,min,max}=Math;
const fire=(u,h)=>h>abs(u)&&h>.05?2:u<-.05?3:u>.05?1:0;

function options([x,y,vx,vy,a,w,L,R]){
  const turn=L||R?-w:.5*(max(-.4,min(.4,.5*x+vx))-a)-w;
  const lift=L||R?-.65*vy:.5*(.55*abs(x)-y)-.5*vy;
  const regular=fire(turn,lift);
  let choices=1<<regular;
  if(L&&R)choices|=1;
  if(L!==R&&abs(a)>.05)choices|=1<<(a<0?3:1);
  if(y<.2&&abs(vx)<.08&&abs(a)<.1){
    choices|=(1<<fire(.55*turn,lift))|(1<<fire(turn,lift+.04))|(1<<fire(.55*turn,lift+.04));
  }
  return choices;
}
const count=n=>(n&1)+((n>>1)&1)+((n>>2)&1)+(n>>3);
const single=n=>31-Math.clz32(n);

// In a flight each step, including coast, always consumes two uniforms.
// Cache these draws by index so that restoring siblings restores the stream.
function sample(seed){
  const stream0=streamAt(stream,seed);
  let state=seed,steps=0;
  function random(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  const pick=bits=>{let k=Math.floor(random()*count(bits));while(k-->0)bits&=bits-1;return single(bits&-bits)};
  for(let j=0;j<limit;j++){
    const e=ship(kernel,stream0,15);
    let prefix='';
    while(!e.done){
      const choices=options(e.state),branch=count(choices)>1;
      const action=branch?pick(choices):single(choices);
      if(branch)prefix+=action;
      e.step(action);steps++;
    }
    if(e.outcome==='landed')return {seed,leaves:j+1,steps,found:{prefix,ticks:e.steps,score:e.score},status:'rescued'};
  }
  return {seed,steps,leaves:limit,found:null,status:'open'};
}
// Optional canonical fingerprint, in depth-first order. Forks contribute
// the 4-bit set of actions and the decision time (uint16 little-endian).
// Terminals use 16 + the landing bit and the final step count.
function fingerprint(){
  const hash=createHash('sha256'),block=Buffer.allocUnsafe(3*32768);
  let used=0;
  return {put(tag,t){
    block[used++]=tag;block[used++]=t&255;block[used++]=t>>>8;
    if(used===block.length){hash.update(block);used=0}
  },digest(){return hash.update(block.subarray(0,used)).digest('hex')}};
}
function search(seed){
  const sign=process.env.SIGN==='1'?fingerprint():null;
  const env=ship(kernel,streamAt(stream,seed),15);
  const rng=env.rng,draws=Float64Array.from({length:2000},()=>rng.random());
  let n=0;
  env.rng={random:()=>draws[n++]};
  const tree={seed,branches:{},terminals:{}};
  let leaves=0,nodes=0,maxDepth=0,prefix='',found=null,steps=0;
  function walk(e,depth){
    maxDepth=max(depth,maxDepth);
    while(!e.done){
      const actions=options(e.state);
      if(count(actions)===1){
        e.step(single(actions));steps++;continue;
      }
      nodes++;
      sign?.put(actions,e.steps);
      if(audit)tree.branches[prefix]=[e.steps,[0,1,2,3].filter(u=>actions&(1<<u)).join('')];
      // The kernel has returned. All mutable Box2D data, including the
      // allocator and contact lists, live in the instance's linear memory.
      assert.equal(heap.buffer,kernel.memory.buffer);
      const snapshot=pool[depth]??=Buffer.allocUnsafe(image.length+(complete?0:last.length));
      snapshot.set(image);
      if(!complete)snapshot.set(last,image.length);
      const clock=n;
      let remaining=actions;
      while(remaining){
        const bit=reversed?1<<single(remaining):remaining&-remaining,action=single(bit);
        remaining^=bit;
        const child={...e};
        prefix+=String(action);
        child.step(action);steps++;
        walk(child,depth+1);
        if(found)return;
        prefix=prefix.slice(0,-1);
        if(leaves>=limit&&remaining)return;
        if(!remaining)break;
        image.set(snapshot.subarray(0,image.length));
        if(!complete)last.set(snapshot.subarray(image.length));
        n=clock;
      }
      return;
    }
    assert.equal(n,2*e.steps);
    leaves++;
    sign?.put(e.outcome==='landed'?17:16,e.steps);
    if(leaves%250000===0)console.log(seed,leaves,nodes,maxDepth,steps,prefix);
    if(audit)tree.terminals[prefix]=[e.steps,+(e.outcome==='landed'),e.score];
    if(e.outcome==='landed')found={prefix,ticks:e.steps,score:e.score};
  }
  walk(env,0);
  assert.ok(complete||tail.equals(originalTail));
  if(audit&&!found&&leaves<limit)appendFileSync(audit,JSON.stringify(tree)+'\n');
  return {seed,leaves,nodes,steps,maxDepth,found,...(sign?{tree_sha256:sign.digest()}:{}),status:found?'rescued':leaves<limit?'exhausted':'open'};
}
const prior=existsSync(target)?readFileSync(target,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l).seed):[];
let j=0;
for(const [seed,landed] of fixed){
  if(landed||prior.includes(seed)||(selected&&!selected.has(seed)))continue;
  const r=process.env.ORDER==='sample'?sample(seed):search(seed);
  appendFileSync(target,JSON.stringify(r)+'\n');
  if(++j%20===0||r.found)console.log(j,seed,r.status,r.leaves,r.maxDepth);
}
kernel.dispose();
