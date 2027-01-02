import {CallLog,invoke,nested} from '../calls.js';
import {gram,fit,calibrate,cross,score,ranking,width} from './ridge.js';
import {load} from './data.js';

const log=new CallLog(),levels=[384,304,240,192,152,120,96,76,60,48,36,28,24];
let w,bank,job,iterator;
const view=(type,p,n)=>new type(w.memory.buffer,p,n);
const exec=(name,...args)=>invoke('wasm.'+name,()=>w[name](...args));
async function init(){
  const signal=new AbortController().signal;
  const [dict,support,wasm]=await Promise.all([load('dictionary.npz',signal),load('support.gz',signal),fetch(new URL('omni.wasm',import.meta.url))]);
  w=(await WebAssembly.instantiate(await wasm.arrayBuffer())).instance.exports;
  w._initialize();
  view(Uint8Array,w.buffer(0),dict.length).set(dict);w.init();
  bank=new Int8Array(support.buffer);
}
function* encode(branch,mirror){
  exec('begin',branch);
  yield {op:log.emit(6,branch+' · '+(mirror?'flip':'direct')),branch,mirror};
  for(let k=0;k<levels.length;k++){
    const side=levels[k];
    yield {op:log.emit(7,side+' px'),side};
    const p=exec('gradient',k,mirror);
    yield {op:log.emit(8,side+' × '+side),edge:k===0?view(Uint8Array,p,side*side).slice():null};
    const d=exec('describe');
    yield {op:log.emit(9,d*d+' × 80')};
    const ids=view(Uint16Array,exec('assign'),d*d);
    yield {op:log.emit(10,'#'+ids[Math.floor(d/2)*(d+1)]),count:d*d,d,patterns:k===0?ids.slice():null};
  }
  const f=view(Float32Array,exec('fisher',mirror),81920);
  yield {op:log.emit(11,f[0].toPrecision(5))};
}
function* predict(pixels){
  const training=invoke('gram',()=>gram(bank));
  yield {op:log.emit(0,'λ = '+training.lambda.toPrecision(5))};
  const fits=[];
  for(let j=0;j<20;j++){
    fits.push(invoke('fit',()=>fit(training,j)));
    yield {op:log.emit(1,'c['+j+'] · '+fits[j].sd.toPrecision(6)),fit:j};
  }
  const scales=invoke('calibrate',()=>calibrate(fits));
  yield {op:log.emit(2,'scale[0] = '+scales[0].toPrecision(7))};
  view(Uint8Array,w.buffer(2),11025).set(pixels);
  const views=view(Uint8Array,exec('makeViews'),10*384*384);
  yield {op:log.emit(3,'10 × 384 × 384'),views:views.slice()};
  for(let i=0;i<10;i++){
    exec('view',i);yield {op:log.emit(4,(i+1)+' / 10'),i};
    for(let j=0;j<2;j++){
      yield {op:log.emit(5,String(j)),branch:j};
      for(let mirror=0;mirror<2;mirror++)yield* nested('encode',encode(j,mirror));
      const pair=view(Float32Array,exec('pair'),81920);
      yield {op:log.emit(12,'f[0] = '+pair[0].toPrecision(5))};
    }
    exec('accumulate');yield {op:log.emit(13,(i+1)+' × 163,840')};
  }
  const q=view(Float32Array,exec('queryVector'),width);
  yield {op:log.emit(14,'q[0] = '+q[0].toPrecision(5))};
  const x=invoke('cross',()=>cross(bank,q,training));
  yield {op:log.emit(15,'x[0] = '+x[0].toPrecision(5))};
  const scores=[];
  for(let j=0;j<20;j++){
    const value=invoke('score',()=>score(x,fits[j],scales[j]));
    scores.push(value);
    yield {op:log.emit(16,'s['+j+'] = '+value.toFixed(6)),j,value};
  }
  const order=invoke('ranking',()=>ranking(scores));
  yield {op:log.emit(17,'argmax = '+order[0]),order,done:true};
}
onmessage=async({data})=>{
  try{
    if(data.init){await init();postMessage({ready:true});return}
    if(data.pixels){job=data.job;iterator=predict(data.pixels)}
    if(data.job!==job)return;
    const events=[],start=performance.now();
    do{
      const {value}=log.next(iterator,'predict');
      events.push(value);
      if(data.single||value.done||value.op.line<7||value.op.line>10)break;
    }while(performance.now()-start<16&&events.length<15);
    postMessage({job,events});
  }catch(e){postMessage({error:String(e)})}
};
