// Two reviewed builds only. Insert read-only probes in memory after digest checks.
// Addresses refer to the original function body, including local declarations.
// There are no indirect calls, start, table elements, or imported functions.
import {variants,exact} from './source.js';
export const canSuspend=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function';
const invariant=(ok,label)=>{if(!ok)throw Error('FTLC · '+label)};
function reader(bytes){
  let p=0;
  function byte(){invariant(p<bytes.length,'Unexpected end');return bytes[p++]}
  function uint(){
    let n=0,b,k=0;
    do{b=byte();n+=(b&127)*2**k;k+=7}while(b&128);
    return n;
  }
  function skip(n){p+=n;invariant(p<=bytes.length,'Invalid span')}
  function block(){const n=uint();skip(n);return bytes.subarray(p-n,p)}
  return {byte,uint,skip,block,get pos(){return p},get left(){return bytes.length-p}};
}
function leb(n){
  const a=[];
  do{const b=n&127;n>>>=7;a.push(n?b|128:b)}while(n);
  return a;
}
const vec=b=>[...leb(b.length),...b],name=s=>vec(new TextEncoder().encode(s));
function instruction(r){
  const code=r.byte();
  if(code===16)return r.uint();
  if([2,3,4,12,13,32,33,34,35,36,65,66].includes(code))r.uint();
  else if(code===14){for(let i=r.uint()+1;i--;)r.uint()}
  else if(code>=40&&code<=62){r.uint();r.uint()}
  else if(code===67||code===68)r.skip(code===67?4:8);
  else if(code===252){
    const sub=r.uint();invariant(sub<8||sub===10||sub===11,'Bulk operation');
    if(sub===10)r.uint();
    if(sub>=8)r.uint();
  }else invariant([0,1,5,11,15,26,27].includes(code)||code>=69&&code<=196,'Unexpected opcode');
  return -1;
}

const zero=[68,0,0,0,0,0,0,0,0];
const integer=x=>[65,x],local=x=>[32,x];
function breakpoint(tag,spin,partial){
  // At the signed i32 return of the upright classifier, tee the operand
  // into a dead i32 scratch local. The same value stays on the operand stack.
  const out=!spin&&tag===4?[34,4]:[];
  const sweep=spin?6:9;
  if(partial){
    // A completed interior row. The last row has a dedicated end-of-loop stop.
    out.push(...local(sweep),...integer(spin?32:28),112,69,
      ...local(sweep),...integer(spin?0:29),75,113,4,64);
  }
  out.push(...integer(tag),...local(1),...(spin?local(11):integer(0)),...(spin?local(3):integer(0)));
  if(tag===3){
    if(spin)out.push(...local(6),...local(5));
    else out.push(...local(9),...local(1),107,...integer(2),118,...local(8));
  }else if(tag===2)out.push(...(partial?local(sweep):integer(spin?0:29)),...integer(0));
  else if(tag===4)out.push(...local(spin?29:4),...integer(0));
  else out.push(...integer(0),...integer(0));
  const prop=i=>i<0?zero:spin?local(i):[...local(i),187];
  const geom=spin?[12,20,21,18]:[3,12,13,7];
  const slots=spin?[16,13,14,23,24,12,22,18,19,20]:[5,2,6,7,11,12,13,20,21,3];
  for(let k=0;k<4;k++)out.push(...(tag===3&&k===0?local(spin?17:18):
    prop(tag===1?geom[k]:tag===4&&k===0&&spin?10:-1)));
  for(let k=0;k<10;k++)out.push(...prop(tag===3?slots[k]:-1));
  out.push(16,0);
  if(partial)out.push(11);
  return out;
}

async function instrument(id,bytes){
  const spin=id==='jointspin',m=variants[id];
  await exact(bytes,m.length,m.wasm);
  const r=reader(bytes),d=new Map();
  r.skip(8);
  while(r.left)d.set(r.byte(),r.block());
  invariant([...d.keys()].join()==='1,3,4,5,6,7,10,11'&&d.get(1)[0]===12,'Unreviewed sections');
  // Add stop(6 i32, 14 f64) and hit(i32, i32). Only original function indices shift.
  d.set(1,[14,...d.get(1).slice(1),96,20,...Array(6).fill(127),...Array(14).fill(124),0,96,2,127,127,0]);
  d.set(2,[2,...name('trace'),...name('stop'),0,12,...name('trace'),...name('hit'),0,13]);
  const exports=reader(d.get(7)),entries=[];
  for(let i=exports.uint();i--;){
    const key=exports.block(),kind=exports.byte(),index=exports.uint();
    entries.push([...vec(key),kind,...leb(index+(kind===0?2:0))]);
  }
  d.set(7,[entries.length,...entries.flat()]);
  const code=reader(d.get(10)),n=code.uint(),next=[n];
  const points=spin?[312,480,882,1324,1550]:[110,255,659,1057,1382];
  const partial=spin?870:642;
  const sites=new Set();
  invariant(n===19,'Function count');
  for(let fn=0;fn<n;fn++){
    const body=code.block(),b=reader(body);
    for(let j=b.uint();j--;){b.uint();b.byte()}
    const out=[...body.subarray(0,b.pos)];
    while(b.left){
      const start=b.pos,target=instruction(b);
      if(fn===12&&(points.includes(start)||start===partial)){
        sites.add(start);
        out.push(...breakpoint(start===partial?2:points.indexOf(start),spin,start===partial));
      }
      if(target>=0){
        // Observe the call just before it runs. Its original arguments stay underneath.
        if(fn!==1)out.push(...integer(fn),...integer(target),16,1);
        out.push(16,...leb(target+2));
      }else out.push(...body.subarray(start,b.pos));
    }
    next.push(...vec(out));
  }
  invariant(sites.size===6&&!code.left,'Missing stop');
  d.set(10,next);
  const module=[...bytes.subarray(0,8)];
  for(let i=1;i<=11;i++)if(d.has(i))module.push(i,...vec(d.get(i)));
  return WebAssembly.compile(new Uint8Array(module));
}

// The verified direct graph is acyclic. For any caller the last entry of
// that function determines its active parent until the caller returns.
function callPaths(){
  const names={4:'hypot',9:'pow',16:'cos',17:'fmax',18:'sin'};
  const frames=[],paths=[];
  frames[12]={path:'f',children:[]};
  let clock=0;
  function hit(caller,target){
    const parent=frames[caller];
    let next=parent.children[target];
    if(!next){
      next={path:parent.path+' › '+(names[target]||'wasm['+target+']'),children:[],n:0,at:0};
      parent.children[target]=next;paths.push(next);
    }
    frames[target]=next;
    next.n++;next.at=++clock;
  }
  function flush(){
    return paths.filter(x=>x.n).sort((a,b)=>a.at-b.at).map(v=>{
      const x={path:v.path,n:v.n};v.n=0;return x;
    });
  }
  return {hit,flush};
}

// The wrapper caches only an in-memory compilation for the most recent variant.
let cached;
export async function build({id,text,wasm}){
  invariant(Object.hasOwn(variants,id)&&wasm instanceof Uint8Array,'Variant');
  const m=variants[id];
  await exact(new TextEncoder().encode(text),m.size,m.c);
  if(cached?.id===id){
    await exact(wasm,m.length,m.wasm);
    return cached;
  }
  const bytes=new TextEncoder().encode(text.split('"')[1]);
  invariant(bytes.length===m.packed,'Packed size');
  return cached={id,bytes,module:await instrument(id,wasm)};
}

export async function* run(program,input,live=canSuspend){
  invariant(input instanceof Uint8Array&&input.length===784,'Input shape');
  const {id,bytes,module}=program,spin=id==='jointspin',width=spin?32:28;
  const A=spin?Float64Array:Float32Array,P=spin?Int32Array:Uint8Array;
  const calls=callPaths(),queue=[];
  let stage=0,view=0,ix,cursor,total,lastRow,prev,win,gate=null,deliver,fail,halt=false;
  const capture=(tag,base,slot,ptr,i,offset,mass,cx,cy,skew,...acc)=>{
    invariant(tag===stage&&view===(spin?3-slot:0)&&!gate,'Stop sequence');
    const e={pos:tag+1,view,owner:'f',calls:calls.flush()};
    const mem=mod.memory.buffer;
    if(tag===0){
      e.plane=Uint8Array.from(new P(mem,spin?ptr:mod.pixels.value,width**2));
      total=e.plane.reduce((a,v)=>a+v,0);lastRow=spin?992:755;
      ix=127;cursor=0;prev=Array(10).fill(0);stage=1;
    }else if(tag===1){
      invariant([mass,cx,cy,skew].every(Number.isFinite)&&Math.abs((mass-total)-(spin?1e-9:1))<1e-6,'Moments');
      Object.assign(e,{mass,cx,cy,skew});stage=2;
    }else if(tag===2){
      e.from=lastRow-1;e.to=i;
      e.bins=new A(mem,base,128).slice();
      invariant(i<lastRow&&e.bins.every(x=>x>=0&&Number.isFinite(x)),'Feature row');
      lastRow=i;if(i===(spin?0:29))stage=3;
    }else if(tag===3){
      const size=spin?2+Number(i%6===0):3;
      invariant(i===ix&&offset===(spin?16783544+cursor+size:cursor-384),'Parameter cursor');
      e.ix=i;e.power=mass;e.bytes=new Uint8Array(mem,16783544+cursor,size).slice();e.offset=cursor;
      invariant(e.bytes.every((b,j)=>b===bytes[cursor+j])&&acc.every(Number.isFinite),'Parameter bytes');
      cursor+=size;
      e.scores=acc.reverse();  // The C slot for digit d is 9-d.
      e.delta=e.scores.map((v,j)=>v-prev[j]);prev=e.scores;
      if(--ix<0)stage=4;
    }else{
      invariant(cursor===bytes.length&&ix===-1,'Complete pack');
      if(!spin)invariant(new A(mem,base+512,10).every((x,k)=>Object.is(x,prev[9-k])),'Spilled scores');
      const digit=spin?9-i:i,value=spin?mass:prev[i];
      if(!win||value>win.value)win={digit,value,view};
      invariant(digit===win.digit&&value===win.value,'Selected score');
      e.best=win;view++;stage=0;
    }
    if(!live){queue.push(e);return}
    return new Promise((resolve,reject)=>{gate={resolve,reject};deliver(e)});
  };
  const stop=live?new WebAssembly.Suspending(capture):capture;
  const mod=new WebAssembly.Instance(module,{trace:{stop,hit:calls.hit}}).exports;
  mod._initialize();
  new P(mod.memory.buffer,mod.pixels.value,784).set(input);
  const finish=label=>{
    invariant(!gate&&stage===0&&view===(spin?4:1)&&win.digit===label,'Return');
    return {pos:6,view:view-1,owner:'f',calls:calls.flush(),last:true,label,best:win};
  };
  if(!live){
    const end=finish(mod.f(mod.pixels.value));
    yield*queue;yield end;return;
  }
  const f=WebAssembly.promising(mod.f);
  try{
    for(;;){
      const e=await new Promise((resolve,reject)=>{
        deliver=resolve;fail=reject;
        if(gate){
          const old=gate;gate=null;old.resolve();
        }else{
          f(mod.pixels.value).then(finish).then(x=>deliver(x)).catch(err=>{if(!halt)fail(err)});
        }
      });
      yield e;
      if(e.last)return;
    }
  }finally{
    halt=true;
    if(gate){gate.reject(new Error('Stopped'));gate=null}
  }
}
