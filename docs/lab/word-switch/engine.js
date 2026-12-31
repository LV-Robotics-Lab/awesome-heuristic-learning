import {runtime} from '../jepa2265/source.js';
import {engine as mujoco} from '../billiards/world.js';
import {original,verified} from '../upstream.js';
import {pinsHash} from './pin.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function local(path,digest,signal){
  const r=await fetch(new URL(path+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing word-switch file '+path);
  return decode(await verified(await r.arrayBuffer(),digest));
}
function bridge(mj){
  let m,d,last;
  globalThis.wordVersion=mj.mj_versionString();
  globalThis.wordModel=xml=>{
    if(xml!==last){
      d?.delete();m?.delete();
      const fs=new mj.MjVFS();
      try{m=mj.MjModel.from_xml_string(xml,fs)}finally{fs.delete()}
      if(m.nq!==117||m.nv!==101||m.nu!==5||m.opt.timestep!==.0025)throw Error('Unexpected model');
      d=new mj.MjData(m);
      last=xml;
    }
    return JSON.stringify([m.nq,m.nv,m.nu]);
  };
  globalThis.wordAdvance=(buf,n)=>{
    const view=buf.getBuffer('f64'),a=view.data,x=m.nq,y=x+m.nv;
    try{
      if(n<0)mj.mj_resetData(m,d);
      else{
        // qpos, qvel and five targets are NumPy views in the Python adapter.
        // All other solver state stays in this single MjData between calls.
        d.qpos.set(a.subarray(0,x));d.qvel.set(a.subarray(x,y));d.ctrl.set(a.subarray(y));
        if(n===0)mj.mj_forward(m,d);
        else for(let i=0;i<n;i++)mj.mj_step(m,d);
      }
      a.set(d.qpos);a.set(d.qvel,x);a.set(d.ctrl,y);
      return d.time;
    }finally{view.release()}
  };
}

async function install(signal){
  const pins=JSON.parse(await local('pins.json',pinsHash,signal));
  const files=Object.keys(pins.files);
  const [py,mj,bytes,adapter,observer]=await Promise.all([
    runtime(['numpy','scipy','pillow']),mujoco(),
    Promise.all(files.map(path=>original({repo:pins.repo,sha:pins.sha,path,
      digest:pins.files[path],file:'word-switch/'+path,timeout:16000,signal}))),
    local('bridge.py',pins.adapters['bridge.py'],signal),local('observe.py',pins.adapters['observe.py'],signal)
  ]);
  signal.throwIfAborted();
  bridge(mj);
  py.FS.mkdirTree('/word');
  const src={};
  files.forEach((path,i)=>{
    src[path]=decode(bytes[i]);
    py.FS.writeFile('/word/'+path,new Uint8Array(bytes[i]));
  });
  py.runPython("import sys\nsys.path.insert(0,'/word')");
  py.runPython(adapter);
  py.runPython(observer);
  return {py,src};
}

// Suspend inside the original bench.run at the observed Python frame. A reset
// releases the old stack before a new trial can access the same MuJoCo data.
function suspended(fn,unpack){
  let previous=Promise.resolve();
  return config=>{
    let live=true,started=false,release,waiter;
    const deliver=data=>waiter?.resolve({done:false,value:unpack(data)});
    return {
      next(){
        return new Promise((resolve,reject)=>{
          waiter={resolve,reject};
          if(started){release(true);return}
          started=true;
          previous=previous.then(async()=>{
            if(!live)return;
            globalThis.wordGate=data=>new Promise(wake=>{release=wake;deliver(data)});
            try{
              const last=await fn.callPromising(JSON.stringify(config),-1);
              if(live)deliver(last);
            }catch(err){waiter.reject(err)}
            finally{delete globalThis.wordGate;release=null}
          });
        });
      },
      return(){live=false;release?.(false);return {done:true}}
    };
  };
}

export async function init(signal){
  const {py,src}=await install(signal);
  let rgb;
  globalThis.wordRGB=buf=>{
    const view=buf.getBuffer('u8');
    try{rgb=view.data.slice()}finally{view.release()}
  };
  const unpack=text=>{
    const event=JSON.parse(text);
    if(event.kind==='rgb'){
      if(rgb?.length!==624000)throw Error('Unexpected sensor size');
      event.rgb=rgb;
    }
    rgb=null;
    return event;
  };
  const run=py.globals.get('trace_run');
  const jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&typeof run.callPromising==='function';
  const info={...JSON.parse(py.runPython('describe()')),src,jspi};
  function prefix(config){
    // Without JSPI run only through the stop requested. A fast-forward
    // request can ask for a whole batch at once, still from the same seed.
    const pending=[];
    let next=1;
    return {
      requestStops(count){
        globalThis.wordStop=data=>pending.push(unpack(data));
        try{
          pending.push(unpack(run(JSON.stringify(config),next+count-1,next)));
          next+=count;
        }finally{delete globalThis.wordStop}
      },
      next(){
        if(!pending.length)this.requestStops(1);
        return {value:pending.shift(),done:false};
      }
    };
  }
  return {info,run:jspi?suspended(run,unpack):prefix};
}
