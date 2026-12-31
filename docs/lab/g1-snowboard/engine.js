import {runtime} from '../jepa2265/source.js';
import {verified,original} from '../upstream.js';
import {pinsHash} from './pin.js';
import {world,unpack} from './world.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function local(file,hash,signal){
  const r=await fetch(new URL(file+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing snowboard adapter '+file);
  return decode(await verified(await r.arrayBuffer(),hash));
}

async function assets(hash,signal){
  const meta=JSON.parse(await local('meshes.json',hash,signal));
  const url=new URL('meshes.bin?v='+meta.packed.slice(0,12),import.meta.url);
  const packed=await verified(await unpack(url,signal),meta.packed);
  const table=new DataView(packed),bytes=new Uint8Array(packed);
  const out=new Uint8Array(meta.length);
  let start=0;
  for(const [off,len] of Object.values(meta.meshes)){
    out.set(bytes.subarray(start,start+84),off);
    const n=table.getUint32(start+80,true),vertices=table.getUint32(start+84,true);
    const count=table.getUint32(start+88,true);
    const base=start+92,norm=base+vertices*12;
    if(len!==84+50*n)throw Error('Invalid mesh dimensions');
    let index=0,j=norm+12*n;
    for(let i=0;i<n;i++){
      const pos=off+84+50*i;
      for(let k=0;k<12;k++)out[pos+k]=bytes[norm+n*k+i];
      for(let k=1;k<4;k++){
        let value=0,shift=0,part;
        do{
          part=bytes[j++];value|=(part&127)<<shift;shift+=7;
        }while(part&128);
        index+=(value>>>1)^-(value&1);
        if(index<0||index>=vertices)throw Error('Invalid vertex index');
        out.set(bytes.subarray(base+12*index,base+12*(index+1)),pos+12*k);
      }
    }
    if(j!==norm+12*n+count)throw Error('Invalid mesh length');
    start=j;
  }
  if(start!==bytes.length)throw Error('Invalid mesh trailer');
  // Recover the exact 59 binary STLs before compiling the MJCF.
  await verified(out.buffer,meta.sha256);
  return world(out,meta,signal);
}

async function install(signal,load){
  const manifest=JSON.parse(await local('pins.json',pinsHash,signal));
  const paths=Object.keys(manifest.files);
  const [py,dynamics,raw,bridge,watch]=await Promise.all([
    load(['numpy','scipy']),assets(manifest.adapters['meshes.json'],signal),
    Promise.all(paths.map(path=>original({repo:manifest.repo,sha:manifest.sha,path,
      file:'g1-snowboard/'+path,digest:manifest.files[path],timeout:18000,signal}))),
    ...['bridge.py','observe.py'].map(file=>local(file,manifest.adapters[file],signal))
  ]);
  signal.throwIfAborted();
  py.FS.mkdirTree('/snow/assets');
  const src={};
  paths.forEach((path,i)=>{
    src[path]=decode(raw[i]);
    py.FS.writeFile('/snow/'+path,new Uint8Array(raw[i]));
  });
  py.runPython("import sys\nsys.path.insert(0,'/snow')");
  py.runPython(bridge);
  py.runPython(watch);
  const run=py.globals.get('snow_run');
  const jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&typeof run.callPromising==='function';
  const info={...JSON.parse(py.runPython('describe()')),src,jspi,geometry:dynamics.geometry()};
  return {info,dynamics,run};
}

// Keep a single active Python stack. After a reset the old stack unwinds
// before a new MjData can be created.
function suspend(run,event){
  let previous=Promise.resolve();
  return config=>{
    let live=true,started=false,release,waiter;
    function deliver(data){waiter?.resolve({done:false,value:event(data)})}
    return {
      next(){
        return new Promise((resolve,reject)=>{
          waiter={resolve,reject};
          if(started){release(true);return}
          started=true;
          previous=previous.then(async()=>{
            if(!live)return;
            globalThis.snowGate=data=>new Promise(wake=>{release=wake;deliver(data)});
            try{
              const last=await run.callPromising(JSON.stringify(config),-1);
              if(live)deliver(last);
            }catch(err){waiter.reject(err)}
            finally{delete globalThis.snowGate;release=null}
          });
        });
      },
      return(){live=false;release?.(false);return {done:true}}
    };
  };
}

export async function init(signal,load=runtime){
  const {info,dynamics,run}=await install(signal,load);
  function event(data){
    const e=JSON.parse(data);
    e.bodies=dynamics.pose();
    return e;
  }
  function prefix(config){
    const pending=[];
    let next=1;
    return {
      requestStops(count){
        globalThis.snowStop=data=>pending.push(event(data));
        try{
          pending.push(event(run(JSON.stringify(config),next+count-1,next)));
          next+=count;
        }finally{delete globalThis.snowStop}
      },
      next(){
        if(!pending.length)this.requestStops(1);
        return {value:pending.shift(),done:false};
      }
    };
  }
  return {info,run:info.jspi?suspend(run,event):prefix};
}
