// The two WebAssembly modules own separate memories. Explicit byte copies
// reproduce the pointer-based ctypes ABI; no filesystem, CLI or worker pool.
import {assets} from './assets.js';
import {kernel} from './kernel.js';
import {exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';

export const source='https://github.com/fxxie2/cbwbt_blog/tree/'+assets.rev+'/code/controllers/x2';
export const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function unpack(file,spec,signal){
  const url=new URL(file,import.meta.url);
  url.searchParams.set('v',spec.sha.slice(0,12));
  const r=await fetch(url,{signal});
  if(!r.ok||!r.body)throw Error(file+' HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),spec.size,spec.sha);
}

async function program(signal,assets,root){
  const blob=await unpack(root+'code.bin',assets.code,signal);
  const files={};
  let offset=0;
  for(const [name,{size,sha}] of Object.entries(assets.items)){
    files[name]=await verified(blob.subarray(offset,offset+size),sha);
    offset+=size;
  }
  if(offset!==blob.length)throw Error('X2 file layout');
  return files;
}

async function visual(signal,assets,root){
  const bytes=await unpack(root+'shell.bin',assets.shell,signal);
  let offset=0;
  const meshes={};
  const shapes=assets.shell.shapes.map(([i,n,m,...color],mesh)=>{
    const v=new Float32Array(bytes.buffer,offset,n*3);offset+=v.byteLength;
    const f=new Uint16Array(bytes.buffer,offset,m*3);offset=(offset+f.byteLength+3)&~3;
    meshes[mesh]={v,f};
    return {i,mesh,color};
  });
  if(offset!==bytes.length)throw Error('X2 drawing layout');
  return {shapes,meshes};
}

export async function bundle(signal,shell=true,modelSpec=null){
  const {manifest=assets,mapping=kernel,root='',surface=root}=modelSpec||{};
  const [core,files,art]=await Promise.all([
    unpack(root+'tracker.bin',mapping,signal).then(WebAssembly.compile),
    program(signal,manifest,root),shell?visual(signal,manifest,surface):null
  ]);
  return {core,files,art,bodies:manifest.bodies||35,mapping};
}

export function reactor({core,files,bodies=35,mapping=kernel},py){
  // Full search is clock-free. The optional live budget advances only while
  // Python is active; pausing or stepping the interface does not spend it.
  let wall=false,previous=0,begin=0;
  const now=()=>wall?(previous+performance.now()-begin)/1000:0;
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(core)){
    const api=imports[module]??={};
    api[name]=name==='controller_now'?now:name==='mjp_pluginCount'?()=>0:
      ()=>{throw Error('Unexpected X2 import '+name)};
  }
  const e=new WebAssembly.Instance(core,imports).exports;
  e._initialize();
  if(e.version()!==3011000)throw Error('Expected MuJoCo 3.11.0');
  const base=e.scratch(),end=base+e.capacity();
  const plant=files['model.mjb'];
  new Uint8Array(e.memory.buffer,base,plant.byteLength).set(plant);
  const model=e.load(plant.byteLength),view=e.newData(model);
  const used={models:0,datas:0};
  const heap=()=>py._module.HEAPU8;
  let ptr=base;
  function read(a,n){
    if(!a)return 0;
    if(!Number.isInteger(a)||a<0||a+n>heap().byteLength||ptr+n>end)throw Error('X2 input pointer');
    const p=ptr;
    new Uint8Array(e.memory.buffer,p,n).set(heap().subarray(a,a+n));
    ptr=(ptr+n+31)&~31;
    return p;
  }
  function write(a,p,n){
    if(!a||a<0||a+n>heap().byteLength||p<base||p+n>end)throw Error('X2 output pointer');
    heap().set(new Uint8Array(e.memory.buffer,p,n),a);
  }
  function exchange(fn,address,start,n,toC){
    ptr=base;
    if(toC)read(start,n*8);
    if(fn(address,toC)!==n)throw Error('X2 field layout');
    if(!toC)write(start,base,n*8);
  }
  const draw=(q,pos,rot,i)=>{
    const b=new Float64Array(e.memory.buffer,base,12*bodies);
    b.set(q.subarray(38*i,38*i+38));
    e.draw(model,view);
    pos.set(b.subarray(0,3*bodies),3*bodies*i);rot.set(b.subarray(3*bodies),9*bodies*i);
  };
  const renderState={qpos:new Float64Array(76),xpos:new Float64Array(2*3*bodies),xmat:new Float64Array(2*9*bodies),time:NaN};
  const mj={renderState,mj_fwdPosition(_m,d){for(let i=0;i<2;i++)draw(d.qpos,d.xpos,d.xmat,i)}};
  return {
    mj,used,begin(live){wall=live;previous=0;begin=performance.now()},
    resume(){begin=performance.now()},
    suspend(){previous+=performance.now()-begin},
    python:{
      now,
      model(){used.models++;return e.copyModel(model)},
      copy(m){used.models++;return e.copyModel(m)},
      data(m){used.datas++;return e.newData(m)},
      freeModel(m){e.deleteModel(m);used.models--},
      freeData(d){e.deleteData(d);used.datas--},
      fields(m,a,n,push){exchange(e.modelFields,m,a,n,push)},
      state(d,a,n,push){exchange(e.dataFields,d,a,n,push)},
      op:e.execute,
      velocities(m,d,a){e.bodyVelocity(m,d);write(a,base,bodies*6*8)},
      quatMatrix(out,q){ptr=base;read(q,32);e.quatMatrix();write(out,base+32,72)},
      mulQuat(out,q,r){ptr=base;read(q,32);read(r,32);e.mulQuat();write(out,base+64,32)},
      difference(m,dv,dt,q,r){
        ptr=base;read(q,38*8);ptr=base+38*8;read(r,38*8);
        e.differentiate(m,dt);write(dv,base+76*8,37*8);
      },
      matrixQuat(out,r){ptr=base;read(r,72);e.matrixQuat();write(out,base+72,32)},
      lag(){return e.lag()},
      planStatus(){return e.planStatus()},
      sole(m,a,n,push){exchange(e.sole,m,a,n,push)},
      stepX2(m,d,nominal,a,b,work,out,angles,filter,rows,sent,q,v,p,r,l,tick,k,n,h,palm,initial,deadline){
        e.clearTrace();ptr=base;
        const w=read(work,700*1024),y=read(out,31*8),x=read(angles,260*8),f=read(filter,8000*8);
        const phase=e.stepX2(m,d,nominal,a,b,w,y,x,f,read(rows,k*72*8),read(sent,n*31*8),
          read(q,h*38*8),read(v,h*37*8),read(p,h*42*8),read(r,h*56*8),read(l,h*42*8),
          tick,k,n,h,palm,initial,deadline);
        write(work,w,700*1024);write(out,y,31*8);write(filter,f,8000*8);
        return phase;
      },
      drive(m,d,a,b,work,filter,drives,rows,sent,q,v,p,r,l,out,tick,k,n,h,deadline){
        e.clearTrace();ptr=base;
        const storage=read(work,700*1024),f=read(filter,8000*8),motors=read(drives,3*31*8);
        const fixed=e.fixed(),y=read(out,31*8);
        new Uint32Array(e.memory.buffer,fixed,7).set([m,d,a,b,storage,f,motors]);
        const stopped=e.drive(fixed,read(rows,k*72*8),read(sent,n*31*8),read(q,h*38*8),read(v,h*37*8),
          read(p,h*42*8),read(r,h*56*8),read(l,h*42*8),y,tick,k,n,h,deadline);
        write(work,storage,700*1024);write(filter,f,8000*8);write(out,y,31*8);
        return stopped;
      },
      linearize(m,d,a,b){
        ptr=base;
        const A=read(a,74*74*8),B=read(b,74*31*8);
        e.linearize(m,d,A,B);
        if(a){write(a,A,74*74*8);write(b,B,74*31*8)}
      },
      estimate(palm,m,d,filter,rows,sent,tick,k,n){
        e.clearTrace();ptr=base;
        const f=read(filter,8000*8),x=read(rows,k*72*8),history=read(sent,n*31*8);
        const lag=e['estimate'+palm](m,d,f,x,history,tick,k,n);
        write(filter,f,8000*8);
        return lag;
      },
      run(m,d,work,out,angles,sent,q,v,p,r,l,lag,count,len,palm,initial,clock){
        e.clearTrace();ptr=base;
        const w=read(work,700*1024),y=read(out,31*8);
        const phase=e.run(m,d,w,y,read(angles,260*8),read(sent,count*31*8),
          read(q,len*38*8),read(v,len*37*8),read(p,len*42*8),read(r,len*56*8),
          read(l,len*42*8),lag,count,len,palm,initial,clock);
        write(work,w,700*1024);write(out,y,31*8);
        return phase;
      }
    },
    paths(){
      const start=e.trace(),count=new Int32Array(e.memory.buffer,start,3)[2];
      const table=new Int32Array(e.memory.buffer,start,(count+1)*3);
      const paths=[],calls=[];
      for(let i=1;i<=count;i++){
        const parent=table[i*3];
        const name=mapping.functions[table[i*3+1]];
        paths[i]=(parent?paths[parent]+' › ':'')+name;
        calls.push({path:paths[i],n:table[i*3+2]});
      }
      e.clearTrace();
      return calls;
    }
  };
}
