import {CallLog,invoke,nested} from '../calls.js';
import {verify,files} from './assets.js';

const levels=[384,304,240,192,152,120,96,76,60,48,36,28,24];
const log=new CallLog();
let wasm,job,iteration,done=false;
const floats=(ptr,n)=>new Float32Array(wasm.memory.buffer,ptr,n);
const bytes=(ptr,n)=>new Uint8Array(wasm.memory.buffer,ptr,n);
const exec=(fn,...args)=>invoke('wasm.'+fn,()=>wasm[fn](...args));
function* encode(branch,flip){
  exec('begin',branch);
  yield {op:log.emit(4,flip?'True':'False'),flip,n:384};
  for(let k=0;k<levels.length;k++){
    const n=levels[k];
    yield {op:log.emit(5,n+' px'),n};
    const edge=bytes(exec('gradient',k,flip),n*n);
    yield {op:log.emit(6,n+' × '+n),edge:edge.slice(),n};
    const d=exec('describe');
    yield {op:log.emit(7,d*d+' × 80'),d};
    const ptr=exec('assign');
    const ids=new Uint16Array(wasm.memory.buffer,ptr,d*d),shares=floats(exec('shares'),d*d);
    const mid=Math.floor(d/2)*(d+1);
    yield {op:log.emit(8,'#'+ids[mid]+' · '+(100*shares[mid]).toFixed(1)+'%'),ids:ids.slice(),shares:shares.slice(),count:d*d};
  }
  const vector=floats(exec('fisher',flip),81920);
  yield {op:log.emit(9,'f[0] = '+vector[0].toPrecision(4)),features:vector.slice(0,256)};
}
function* run(sample){
  bytes(wasm.buffer(2),784).set(sample);
  yield {op:log.emit(0,'28 × 28'),sample};
  const views=bytes(exec('makeViews'),10*384*384);
  yield {op:log.emit(1,'10 × 384 × 384'),views:views.slice()};
  for(let i=0;i<10;i++){
    exec('view',i);
    yield {op:log.emit(2,(i+1)+' / 10'),i};
    for(let j=0;j<2;j++){
      yield {op:log.emit(3,String(j)),branch:j};
      for(let flip=0;flip<2;flip++)yield* nested('encode',encode(j,flip));
      const pair=floats(exec('pair'),81920);
      yield {op:log.emit(10,'pair[0] = '+pair[0].toPrecision(4)),features:pair.slice(0,256)};
    }
    exec('accumulate');yield {op:log.emit(11,(i+1)+' × 163,840')};
  }
  const x=floats(exec('center'),163840);
  yield {op:log.emit(12,'x[0] = '+x[0].toPrecision(4)),features:x.slice(0,256)};
  const scores=Array.from(floats(exec('classify'),10));
  yield {op:log.emit(13,'max '+Math.max(...scores).toFixed(6)),scores};
  const top=invoke('top5',()=>scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]).slice(0,5));
  yield {op:log.emit(14,top.join('  ')),top,done:true};
}
async function init(model){
  const module=await WebAssembly.instantiate(await (await fetch(new URL('fashion.wasm',import.meta.url))).arrayBuffer());
  wasm=module.instance.exports;wasm._initialize();
  for(const [i,key] of ['dictionary','linear'].entries()){
    const data=await verify(model[key],files[key][1]);
    bytes(wasm.buffer(i),data.length).set(data);
  }
  wasm.init();
}
onmessage=async({data:m})=>{
  try{
    if(m.model){await init(m.model);postMessage({ready:true});return}
    if(m.sample){
      job=m.job;iteration=run(m.sample);done=false;
    }
    if(job!==m.job||done)return;
    const events=[],start=performance.now();
    // Coalesce completed operations for display. A step request resumes
    // exactly once. No animation clock advances the model independently.
    do{
      const {value}=log.next(iteration,'predict');
      events.push(value);
      if(value.done)done=true;
      if(done||m.single||![5,6,7,8].includes(value.op.line))break;
    }while(performance.now()-start<14&&events.length<15);
    postMessage({job,events});
  }catch(e){postMessage({error:String(e)})}
};
