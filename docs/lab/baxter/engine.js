import {verified} from '../upstream.js';
import {frames,stamps,allowed} from './inputs.js';
import {measure,travel} from './travel.js';

const width=14,ceil=65536;
export async function asset(name,signal){
  const response=await fetch(new URL(name,import.meta.url),{signal,credentials:'omit'});
  if(!response.ok)throw Error(name+' · '+response.status);
  return verified(await response.arrayBuffer(),stamps[name]);
}

export function indexOf(name){
  if(name==='rack')return -1;
  const group='emh'.indexOf(name[0]),n=Number(name.slice(1));
  if(!/^[emh][0-9]{4}$/.test(name)||!(n>=1&&n<=600))return -2;
  return group*600+n-1;
}
export const eligible=id=>id==='rack'||allowed[indexOf(id)]==='1';
export const distances=Array.from({length:29},(_,i)=>25*i-50);
const f32=(m,ptr,len)=>new Float32Array(m.buffer,ptr,len);

function load(wasm,stop){
  let memory;
  const c={clock_time_get(_id,_precision,out){
      new DataView(memory.buffer).setBigUint64(out,BigInt(Math.round(performance.now()*1e6)),true);return 0;
    },
    fd_close:()=>8,fd_seek:()=>8,fd_write:()=>8,poll_oneoff:()=>52};
  const api=new WebAssembly.Instance(wasm,{wasi_snapshot_preview1:c,env:{cycle:stop}}).exports;
  memory=api.memory;
  api._initialize();
  return api;
}
const spare=()=>{throw Error('Unexpected solver call while inspecting a pose')};
function checker(wasm){
  const {memory,malloc,valid,balls,audit}=load(wasm,spare);
  const s=malloc(28*4),b=malloc(15*15*4),out=malloc(6*8),v=malloc(56),sph=malloc(75*16),path=malloc(ceil*56);
  function examine(points,shell,ends=points){
    if(points.length>ceil*width||shell.length>15*15)throw Error('Invalid request');
    f32(memory,s,28).set(ends.subarray(0,28));
    f32(memory,b,shell.length).set(shell);
    f32(memory,path,points.length).set(points);
    const result=audit(path,points.length/width,b,shell.length/15,s,out,v);
    const [checks,length,segment,fraction,limit,endpoint]=new Float64Array(memory.buffer,out,6);
    return {result,checks,length,segment,fraction,limit,endpoint,hit:result===-1?f32(memory,v,width).slice():null};
  }
  function spherePose(q){
    f32(memory,v,width).set(q);balls(v,sph);
    return f32(memory,sph,300).slice();
  }
  function ready(data){
    f32(memory,path,data.length).set(data);
    return !!(valid(path,path+112,(data.length-28)/15)&&valid(path+56,path+112,(data.length-28)/15));
  }
  return {examine,spherePose,ready};
}

// The live stack belongs to the C++ instance. Typed arrays are copied before
// returning to Wasm, which may immediately reuse the stack or grow its heap.
function calls(wasm,input,live){
  let api,memory;
  const pending=[];
  let resume,notify,failed,cancelled=false,complete=false;
  const push=item=>{
    if(notify){const resolve=notify;notify=null;resolve(item)}
    else pending.push(item);
  };
  const stop=(pos,ptr,n,mark,x,where,depth)=>{
    if(cancelled)throw Error('Closed');
    if(n<0||n>ceil||depth<=0||depth>19)throw Error('Trace bounds');
    const stack=Array.from(new Int32Array(memory.buffer,where,depth),k=>frames[k]);
    const event={pos,mark,x,owner:stack.join(' › '),data:f32(memory,ptr,n*width).slice()};
    if(!live){push(event);return}
    return new Promise((resolve,reject)=>{
      resume=abort=>abort?reject(Error('Closed')):resolve();
      push(event);
    });
  };
  api=load(wasm,live?new WebAssembly.Suspending(stop):stop);
  memory=api.memory;
  const a=api.malloc(input.byteLength),o=api.malloc(ceil*56),d=api.malloc(64);
  f32(memory,a,input.length).set(input);
  const args=[1,a,a+56,1,a+112,(input.length-28)/15,ceil,o,d];
  function finish(k){
    if(k<0||k>ceil)throw Error('plan returned '+k);
    complete=true;
    push({done:true,path:f32(memory,o,k*width).slice(),used:new Float64Array(memory.buffer,d,4)[2]});
  }
  let started=false;
  return {
    async next(){
      if(!started){
        started=true;
        if(live)WebAssembly.promising(api.plan)(...args).then(finish).catch(e=>{failed=e;push(null)});
        else finish(api.plan(...args));
      }else if(resume){
        const cont=resume;resume=null;cont(false);
      }
      const event=pending.length?pending.shift():await new Promise(resolve=>{notify=resolve});
      if(!event)throw failed||Error('No return from planner');
      return event;
    },
    close(){if(!complete){cancelled=true;resume?.(true)}}
  };
}

export async function init(signal,options={}){
  const [binary,rack,inputs,code,audit,viewer]=await Promise.all(
    ['planner.bin','rack.bin','shelves.bin','baxter.cpp.txt','audit.cpp.txt','travel.js'].map(name=>asset(name,signal)));
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const wasm=await WebAssembly.compile(binary);
  const check=checker(wasm);
  const live=!options.record&&typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function';
  function request({layout,mm=0}){
    if((!eligible(layout)&&!(options.test&&indexOf(layout)>=0))||!distances.includes(mm)||(layout!=='rack'&&mm))throw Error('Invalid layout');
    if(layout!=='rack')return new Float32Array(inputs,253*indexOf(layout)*4,253);
    const a=new Float32Array(rack.slice(0));
    for(let i=28;i<a.length;i+=15)a[i]+=mm/1000;
    return a;
  }
  async function* run(config){
    const data=request(config),ends=data.slice(0,28),obstacles=data.slice(28);
    if(!check.ready(data))throw Error('Invalid endpoints');
    const reader=calls(wasm,data,live);
    let cycle=1,margin=0,event,stamp=0,pose=ends.slice(0,14);
    try{
      for(;;){
        event=await reader.next();
        if(event.done)break;
        const {pos,mark,x,owner,data:p}=event;
        if(pos===49)margin=mark?x:0;
        if([169,229,313,373].includes(pos))cycle++;
        const blocked=pos===55||pos===202||pos===209||([313,170,316].includes(pos)&&!mark);
        let contact=null;
        if(blocked&&p.length){
          // Independent, denser sweep to *locate* a rejected edge for display.
          // It does not substitute for the planner's own validity result.
          const padded=obstacles.slice();
          for(let j=12;j<padded.length;j+=15){
            padded[j]+=margin;
            if(padded[j+2]>0){padded[j+1]+=margin;padded[j+2]+=margin}
          }
          contact=check.examine(p.length===14?new Float32Array([...p,...p]):p,padded);
        }
        if(p.length)pose=contact?.hit||(pos===352||pos===49||pos===169||pos===229||pos===342?p.slice(0,width):p.slice(-width));
        const state={mark,x,p,pose,margin,blocked,contact,stamp:++stamp,spheres:check.spherePose(pose)};
        if(pos===352)Object.assign(state,{ends,obstacles});
        const hold=pos===313?1250:pos===352?500:pos===342?620:pos===216?480:pos===221?330:pos===379?735:pos===316?290:0;
        yield {cycle,pos,owner,calls:[{path:owner,n:1}],state,yieldFrame:true,delay:hold||([35,48,49,355,93,110].includes(pos)?62:122)};
      }
    }finally{reader.close()}
    const {path,used}=event;
    if(!path.length){
      yield {cycle:cycle+1,pos:22,owner:'audit',state:{pose,used,empty:true,spheres:check.spherePose(pose)},last:true};
      return;
    }
    const report=check.examine(path,obstacles,ends),arc=measure(path);
    if(report.result!==1&&report.result!==-1)throw Error('Rejected output '+report.result);
    const checked=report.hit||path.slice(0,14),valid=report.result===1;
    yield {cycle:cycle+1,pos:valid?59:50,owner:'audit',state:{pose:checked,used,report,p:path,blocked:!valid,
      spheres:check.spherePose(checked)},last:!valid,delay:750,yieldFrame:true};
    if(!valid)return;
    for(const {frame,total,q,d,i} of travel(path,arc)){
      yield {cycle:cycle+2+Math.floor(frame/10),pos:26,owner:'travel',calls:[{path:'travel',n:1}],
        state:{frame,total,pose:q,spheres:check.spherePose(q),used,report,d,i,play:true},
        delay:1000*8/total,yieldFrame:true,last:frame===total};
    }
  }
  return {info:{live,planner:decoder.decode(code),audit:decoder.decode(audit),viewer:decoder.decode(viewer)},run,
    ...(options.test?{check,request,wasm}:{})};
}
