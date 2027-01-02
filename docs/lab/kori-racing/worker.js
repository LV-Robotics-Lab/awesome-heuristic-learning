import {CallLog} from '../calls.js';
import {kernels,begin,step} from './sim.js';

const here='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/';
const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/racing/';
const names=['driver.py','run.py','driver.js','sim.js','car.js'];
async function read(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error('Cannot load '+name);
  return name.endsWith('wasm')?res.arrayBuffer():res.text();
}
async function boot(){
  const entries=await Promise.all(names.map(async name=>{
    const car=name==='car.js',text=await read(car?'../drive/car.js':name);
    return [name,{text,link:(name.endsWith('.py')?upstream:here+(car?'drive/':'kori-racing/'))+name}];
  }));
  return Object.fromEntries(entries);
}

const python=[0,14,15,18,20,24,25,29,30,32,34,36,38,42,43];
const numbers={motor:19,grip:20,component:21,gas:22,spin:23,lock:24,drag:25,slip:26,limit:27,response:28,forces:29,world:30,coverage:31};
function world(s){
  return {state:s.state.slice(),flags:s.flags.slice(),command:[...s.command],seen:s.seen,score:s.score};
}
function* records(task){
  const log=new CallLog(),s=task.s;
  while(!s.done){
    const iter=step(task),cycle=s.t+1;
    for(;;){
      const {done,value}=log.next(iter,'step');
      if(done)break;
      const [pos,raw]=value.key?[numbers[value.key],value.value]:value;
      const {owner,calls}=log.emit(pos,raw);
      const e={pos,observed:raw,raw:python[pos]||0,cycle,owner,calls,cycleEnd:pos===18,last:pos===18&&s.done};
      if(pos===15){
        e.pixels=task.pixels;e.clock=s.clock;
        if(cycle===1){e.map=s.map;e.initial=world(s)}
      }
      if(pos===30)e.moved=world(s);
      if(pos===18)e.lap=s.lap;
      yield e;
    }
  }
}
let api,stream;
self.onmessage=async({data:{type,payload,count,seq,untilCycle}})=>{
  try{
    if(type==='boot'){
      api=await kernels(read);
      postMessage({type:'ready',info:{files:await boot()}});return;
    }
    if(type==='start'){
      if(stream)api.road.release();
      stream=records(begin(api,payload.seed,payload.v));
    }
    const batch=[];
    while(batch.length<count){
      const rec=stream.next();
      if(rec.done)break;
      batch.push(rec.value);
      if(rec.value.last||untilCycle&&rec.value.cycleEnd)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
