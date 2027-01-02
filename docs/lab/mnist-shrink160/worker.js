import {load} from './source.js';
import {classifier} from './engine.js';
import {dataset} from '../mnist/test-set.js';

let engine,queue;
async function boot(){
  const [source,data]=await Promise.all([load(),dataset(new AbortController().signal)]);
  engine=await classifier(source.wasm);
  const {images,labels}=data,errors=[];
  for(let i=0;i<10000;i++)if(engine.predict(images.subarray(784*i,784*i+784))!==labels[i])errors.push(i);
  const packed=engine.packed;
  postMessage({type:'ready',info:{images,labels,errors,files:source.files,packed}},[images.buffer,labels.buffer]);
}

// One stop per measured array slice. C++ scopes were inlined by Clang.
function trace(image){
  const {result,row,part,bins,z,scores}=engine.inspect(image),events=[];
  function push(pos,owner,extra={},call,delay=180){
    events.push({pos,owner,...extra,delay,calls:call?[{path:owner+' › '+call,n:1}]:[],cycle:1});
  }
  push(17,'shrink_160_int',{},'digit');
  push(7,'digit',{},'integer_digit');
  push(71,'integer_digit');
  push(74,'integer_digit',{},'quant_descriptor');
  push(55,'quant_descriptor',{},'histogram');
  for(let i=0;i<12;i++){
    push(132,'histogram',{i,data:row.slice(i*112+16,i*112+96)},null,68);
    push(136,'histogram',{i,data:part.slice((i+1)*32,(i+2)*32)},null,68);
  }
  for(let i=0;i<6;i++)push(141,'histogram',{i,data:bins.slice(i*32,(i+1)*32)},null,135);
  for(let i=0;i<24;i++)push(60,'quant_descriptor',{i,data:z.slice(i*8,i*8+8)},null,52);
  // The emitted loop calculates two products per iteration. Show eight iterations at a time.
  for(let i=0;i<160;i+=16)push(75,'integer_digit',{i,data:z.slice(192+i,208+i)},null,180);
  for(let i=0;i<9;i++)push(81,'integer_digit',{i,score:scores[i]},null,125);
  push(84,'integer_digit',{result,cycleEnd:true,last:true},'winner');
  return events;
}

self.onmessage=async({data:{seq,type,payload,count}})=>{
  try{
    if(type==='boot')return await boot();
    if(type==='start')queue=trace(payload.image);
    if(type==='start'||type==='next')postMessage({seq,type:'batch',batch:queue.splice(0,count)});
  }catch(err){postMessage({type:'error',seq,why:err.message})}
};
