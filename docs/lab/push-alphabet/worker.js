// Keep stepping and reset responsive while Python evaluates contact candidates.
// Events come only from the current CPU Preview invocation.
let cpu, ready=false, busy=false, announced=false, seq, request, index, opening;
const order=['layout','assign','sense','reuse','candidates','rank','plan','retry','action','guard',
  'send','frame','feedback','observe','coverage','rest','check','score'];
let buffer=[],head=0,delivered=0;
const fail=why=>postMessage({type:'error',seq,why});
function launch(){
  cpu?.terminate();
  ready=busy=false;
  const w=cpu=new Worker(new URL('./compute.js',import.meta.url),{type:'module'});
  w.onerror=e=>{if(w===cpu)fail(e.message||'Python worker failed')};
  w.onmessage=({data:d})=>{
    if(w!==cpu)return;
    try{
      if(d.type==='ready'){
        ready=true;
        if(!announced){
          const byName=Object.fromEntries(Object.keys(d.files).map(f=>[f.split('/').pop(),f]));
          index={};
          for(const [name,points] of Object.entries(d.stops)){
            for(const [n,key] of Object.entries(points)){
              const pos=order.indexOf(key)+1,path=byName[name];
              if(!pos||!path)throw Error('Unknown probe '+key);
              index[key]={pos,path,n:+n,key};
            }
          }
          postMessage({type:'ready',info:{files:d.files,widths:d.widths,gate:d.gate,points:order.map(k=>index[k])}});
          announced=true;
        }
        if(opening)run();
      }else if(d.type==='event'){
        const e=d.event,ref=index[e.marker];
        if(!ref||e.line!==ref.n||!ref.path.endsWith('/'+e.source))throw Error('Source mismatch '+e.marker);
        e.pos=ref.pos;
        if(e.last)ending=e;
        else buffer.push(e);
        flush();
      }else if(d.type==='result'){
        busy=false;
        if(!ending||d.result.error)throw Error(d.result.error||'Missing CPU output');
        ending.steps=d.steps;buffer.push(ending);ending=null;
        flush();
      }else if(d.type==='error'){
        busy=false;
        fail(d.error);
      }
    }catch(e){fail(e.message)}
  };
  w.postMessage({type:'boot'});
}
let ending;
function run(){
  busy=true;
  cpu.postMessage({type:'run',...opening});
  opening=null;
}
function flush(){
  if(!request||head===buffer.length)return;
  const limit=Math.min(buffer.length,head+request.count);
  let end=head;
  while(end<limit){
    const e=buffer[end++];
    if(e.last||(request.untilCycle&&(e.cycleEnd||e.yieldFrame)))break;
  }
  const e=buffer[end-1];
  if(!(e.last||end-head===request.count||(request.untilCycle&&(e.cycleEnd||e.yieldFrame))))return;
  const batch=buffer.slice(head,end);
  delivered+=batch.length;head=end;
  if(head>=256){buffer=buffer.slice(head);head=0}
  request=null;postMessage({type:'batch',seq,batch});
}
self.onmessage=({data:d})=>{
  if(d.type==='boot'){launch();return}
  if(d.type==='start'){
    seq=d.seq;head=delivered=0;buffer=[];ending=null;request=null;
    opening={...d.payload,limit:d.count+20};
    if(busy)launch();
    if(ready)run();
  }
  if(seq===d.seq){
    if(busy&&d.type==='next')cpu.postMessage({type:'through',limit:delivered+d.count+20});
    request=d;
    flush();
  }
};
