import {runtime} from '../jepa2265/source.js';
import {source} from '../langid/model.js';
import {original} from '../upstream.js';

let evaluate,check,queue;
async function read(file){
  const r=await fetch(new URL('./'+file,import.meta.url));
  if(!r.ok)throw Error(file+' HTTP '+r.status);
  return r.text();
}
async function boot(){
  const [py,bytes,policy,adapter,bridge]=await Promise.all([
    runtime([]),original({...source,path:'langid_micro.py',file:'hl-langid_micro.py.txt',
      digest:source.py,signal:new AbortController().signal,timeout:16000}),
    read('stop.py'),read('scores.py'),read('bridge.py')
  ]);
  const detector=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  py.runPython(bridge);
  const init=py.globals.get('init');
  const rules=JSON.parse(init(detector,policy,adapter));
  init.destroy();
  evaluate=py.globals.get('evaluate');
  check=py.globals.get('batch');
  postMessage({type:'ready',info:{rules,detector,policy,adapter,bridge,python:py.runPython('__import__("sys").version.split()[0]')}});
}
onmessage=async({data:d})=>{
  try{
    if(d.type==='boot')return await boot();
    if(d.type==='check'){
      const value=JSON.parse(check(JSON.stringify(d.payload)));
      return postMessage({type:'check',seq:d.seq,value});
    }
    if(d.type==='start'){
      if(!d.payload.text||Array.from(d.payload.text).length>2048)throw Error('Message length');
      queue=JSON.parse(evaluate(d.payload.text));
      let cycle=0;
      for(const e of queue){
        if(e.pos===5)cycle++;
        e.cycle=cycle;
        e.last=e.pos===9;
        e.yieldFrame=[6,7,8].includes(e.pos)||e.pos===118&&e.current%5===4;
        e.cycleEnd=e.last||e.pos===8&&!e.decision;
        e.delay=e.pos===8||e.pos===7?500:e.pos===6?370:150;
      }
    }
    const batch=[];
    while(queue?.length&&batch.length<d.count){
      const e=queue.shift();
      batch.push(e);
      if(d.untilCycle&&(e.cycleEnd||e.yieldFrame))break;
    }
    postMessage({type:'batch',seq:d.seq,batch});
  }catch(err){postMessage({type:'error',seq:d.seq,why:String(err)})}
};
