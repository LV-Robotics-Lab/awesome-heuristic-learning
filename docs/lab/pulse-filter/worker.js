import {runtime} from '../jepa2265/source.js';

const asset=async name=>{
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error('Sensor program HTTP '+res.status);
  return res.text();
};
let begin,pull,cursor,length,cache,detect,digits;

async function boot(){
  const [py,raw,hooks]=await Promise.all([runtime([]),asset('source.json'),asset('trace.py.txt')]);
  const ready=py.runPython(hooks+'\nprepare');
  const info=JSON.parse(ready(raw));
  ready.destroy();
  begin=py.globals.get('begin');pull=py.globals.get('pull');
  postMessage({type:'ready',info:{...info,src:JSON.parse(raw)}});
}

// The original evaluator pairs an alarm with the earliest unmatched onset
// up to eight samples old. Score a miss only when that interval closes.
function assess(x,target,y,n){
  if(!detect){
    digits.error+=Math.abs(target-y);
    return {mae:digits.error/(n+1),error:Math.abs(target-y)};
  }
  if(target)digits.pending.push(n);
  let verdict='',delay=null;
  if(y){
    if(digits.pending.length){
      digits.tp++;
      delay=n-digits.pending.shift();
      verdict='tp';
    }else{
      digits.fp++;verdict='fp';
    }
  }
  while(digits.pending.length&&(n-digits.pending[0]>=8||n===length-1)){
    digits.pending.shift();digits.fn++;verdict='fn';
  }
  const {tp,fp,fn}=digits;
  return {tp,fp,fn,verdict,delayMs:delay==null?null:delay*10,waiting:digits.pending.length,
          f1:2*tp/Math.max(1,2*tp+fp+fn)};
}

function cycle(n,[x,target,y,ops]){
  let bg=null,noise=null,forecast=null,threshold=null;
  for(const [pos,owner,calls,key,val,quiet] of ops){
    if(key==='background')bg=val;
    if(key==='noise')noise=val;
    if(key==='p'&&typeof val==='number')forecast=val;
    if(key==='h'&&typeof val==='number')threshold=val;
    cache.push({pos,owner,calls,cycle:n+1,n,x,target,key,val,quiet,bg,noise,forecast,threshold});
  }
  Object.assign(cache.at(-1),{y,cycleEnd:true,last:n+1===length,...assess(x,target,y,n)});
}

onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){await boot();return}
    if(d.type==='start'){
      const {file,group,index}=d.payload;
      length=begin(file,group,index);
      detect=group.startsWith('detect/');
      cursor=0;cache=[];digits={tp:0,fp:0,fn:0,pending:[],error:0};
    }
    const batch=[];
    let complete=0;
    do{
      if(!cache.length&&cursor<length){
        const rows=JSON.parse(pull(d.untilCycle?d.cyclesPerFrame:Math.min(32,Math.max(1,Math.floor(d.count/25)))));
        for(const row of rows)cycle(cursor++,row);
      }
      if(!cache.length)break;
      const e=cache.shift();
      batch.push(e);
      if(e.cycleEnd)complete++;
      if(e.last)break;
    }while(d.untilCycle?complete<d.cyclesPerFrame:batch.length<d.count);
    postMessage({type:'batch',seq:d.seq,batch});
  }catch(e){postMessage({type:'error',seq:d.seq,why:String(e)})}
};
