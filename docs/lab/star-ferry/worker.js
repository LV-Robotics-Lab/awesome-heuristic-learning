import {policy} from './pilot.js';

let source, routes, seq, run;
function* audit(route) {
  // Wrap the helper calls themselves so short-circuited branches never
  // appear in the trace. Array methods and built-ins are left unwrapped.
  const stack=[], entries=[];
  const decide=policy(fn=>(...args)=>{
    stack.push(fn.name);
    const path=stack.join(' › ');
    if(entries.at(-1)?.path===path)entries.at(-1).n++;
    else entries.push({path,n:1});
    try{return fn(...args)}finally{stack.pop()}
  });
  stack.push(decide.name);
  for(let i=0;i<route.inputs.length;i++){
    const [from,raw,expected] = route.decisions[i];
    const window = route.inputs.slice(i,i+5);
    const table = [], state = {};
    let op = 0;
    for(const e of decide(from,window)){
      if(e.key==='extend') table[e.j]=e.value;
      else state[e.key]=e.value;
      if((e.key==='proposal' && raw!==e.value)||(e.key==='choice' && expected!==e.value))
        throw Error('Decision differs from native Rust');
      const cycleEnd=e.key==='choice';
      const calls=entries.length ? entries.splice(0) : null;
      yield {...e,op:op++,pos:source[e.key],owner:decide.name,calls,cycle:i+1,cycleEnd,
        last:cycleEnd && i===route.inputs.length-1,table:table.slice(),state:{...state}};
    }
  }
}
async function load(name){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(name+' '+r.status);
  return r.text();
}
self.onmessage=async ({data:m})=>{
  try {
    if(m.type==='boot'){
      const [code,json]=await Promise.all([load('pilot.js'),load('windows.json')]);
      routes=JSON.parse(json);
      source={};
      code.split('\n').forEach((line,i)=>{
        const k=line.match(/yield \{key:'(\w+)'/);
        if(k)source[k[1]]=i;
      });
      postMessage({type:'ready',info:{code,routes,source}});
      return;
    }
    if(m.type==='start'){
      seq=m.seq;
      run=audit(routes.find(r=>r.id===m.payload.route));
    }
    if(m.seq!==seq||!run)return;
    const batch=[];
    for(let i=0;i<m.count;i++){
      const {value:e}=run.next();
      batch.push(e);
      if(e.last||(m.untilCycle&&e.cycleEnd))break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(error){postMessage({type:'error',seq:m.seq,why:error.message})}
};
