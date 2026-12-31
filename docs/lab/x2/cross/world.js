// The two WebAssembly modules own separate memories. Explicit byte copies
// reproduce the pointer-based ctypes ABI; no filesystem, CLI or worker pool.
import {assets} from './assets.js';
import {kernel} from './kernel.js';
import {shells} from './shells.js';
import {exact} from '../../jepa2265/simulation.js';
import {verified} from '../../upstream.js';

export const source='https://github.com/fxxie2/cbwbt_blog/tree/'+assets.rev+'/code_cross/controller';
export const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function unpack(file,spec,signal){
  const url=new URL(file,import.meta.url);
  url.searchParams.set('v',spec.sha.slice(0,12));
  const r=await fetch(url,{signal});
  if(!r.ok||!r.body)throw Error(file+' HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),spec.size,spec.sha);
}

async function program(signal,robot){
  const pack=assets.programs[robot];
  const blob=await unpack(robot+'.bin',pack,signal);
  const files={};
  let offset=0;
  for(const [name,{size,sha}] of Object.entries(pack.items)){
    files[name]=await verified(blob.subarray(offset,offset+size),sha);
    offset+=size;
  }
  if(offset!==blob.length)throw Error('CBWBT file layout');
  return files;
}

async function visual(signal,robot){
  const shell=shells[robot];
  const bytes=await unpack(shell.file,shell,signal);
  let offset=0;
  const meshes={};
  const shapes=shell.shapes.map(([i,n,m,...color],mesh)=>{
    const v=new Float32Array(bytes.buffer,bytes.byteOffset+offset,n*3);offset+=v.byteLength;
    const f=new Uint16Array(bytes.buffer,bytes.byteOffset+offset,m*3);offset=(offset+f.byteLength+3)&~3;
    meshes[mesh]={v,f};
    return {i,mesh,color};
  });
  if(offset!==bytes.length)throw Error('Drawing layout');
  return {shapes,meshes,robot,bodies:shell.bodies,shadows:shell.shadows};
}

export async function bundle(signal,robot,shell=true){
  const key=kernel.robots[robot];
  if(!Object.hasOwn(kernel.robots,robot))throw Error('Unknown robot');
  const [core,files,art]=await Promise.all([
    unpack('kernel-'+key+'.bin',kernel.variants[key],signal).then(WebAssembly.compile),
    program(signal,robot),shell?visual(signal,robot):null
  ]);
  return {core,files,art};
}

export function reactor({core,files},py){
  const {shape}=JSON.parse(text(files['model.json']));
  const [nq,nv,nu,,,nb]=shape;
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
    if(!Number.isInteger(a)||a<0||a+n>heap().byteLength||ptr+n>end)throw Error('CBWBT input pointer');
    const p=ptr;
    new Uint8Array(e.memory.buffer,p,n).set(heap().subarray(a,a+n));
    ptr=(ptr+n+31)&~31;
    return p;
  }
  function write(a,p,n){
    if(!a||a<0||a+n>heap().byteLength||p<base||p+n>end)throw Error('CBWBT output pointer');
    heap().set(new Uint8Array(e.memory.buffer,p,n),a);
  }
  function exchange(fn,address,start,n,toC){
    ptr=base;
    if(toC)read(start,n*8);
    if(fn(address,toC)!==n)throw Error('CBWBT field layout');
    if(!toC)write(start,base,n*8);
  }
  const draw=(q,pos,rot,i)=>{
    const b=new Float64Array(e.memory.buffer,base,12*nb);
    b.set(q.subarray(nq*i,nq*i+nq));
    e.draw(model,view);
    pos.set(b.subarray(0,3*nb),3*nb*i);rot.set(b.subarray(3*nb),9*nb*i);
  };
  const renderState={qpos:new Float64Array(2*nq),xpos:new Float64Array(2*3*nb),xmat:new Float64Array(2*9*nb),time:NaN};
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
      velocities(m,d,a){e.bodyVelocity(m,d);write(a,base,nb*6*8)},
      quatMatrix(out,q){ptr=base;read(q,32);e.quatMatrix();write(out,base+32,72)},
      mulQuat(out,q,r){ptr=base;read(q,32);read(r,32);e.mulQuat();write(out,base+64,32)},
      matQuat(out,R){ptr=base;read(R,72);e.matQuat();write(out,base+72,32)},
      difference(m,dv,dt,q,r){
        ptr=base;read(q,nq*8);ptr=base+nq*8;read(r,nq*8);
        e.differentiate(m,dt);write(dv,base+2*nq*8,nv*8);
      },
      workSize:e.work_size,filterSize:e.filter_size,robotSize:e.robot_size,
      estimate(m,d,robot,filter,rows,sent,tick,k,n){
        e.clearTrace();ptr=base;
        const desc=read(robot,e.robot_size()),f=read(filter,e.filter_size());
        const x=read(rows,k*(10+2*nu)*8),history=read(sent,n*nu*8);
        const lag=e.f(m,d,desc,f,x,history,tick,k,n);
        write(filter,f,e.filter_size());
        return lag;
      },
      run(m,d,robot,work,out,sent,q,v,p,r,l,lag,count,len,initial,clock){
        e.clearTrace();ptr=base;
        const desc=read(robot,e.robot_size()),w=read(work,e.work_size()),y=read(out,nu*8);
        const phase=e.run(m,d,desc,w,y,read(sent,count*nu*8),read(q,len*nq*8),read(v,len*nv*8),
          read(p,len*42*8),read(r,len*56*8),read(l,len*42*8),lag,count,len,initial,clock);
        write(work,w,e.work_size());write(out,y,nu*8);
        return phase;
      }
    },
    paths(){
      const start=e.trace(),count=new Int32Array(e.memory.buffer,start,3)[2];
      const table=new Int32Array(e.memory.buffer,start,(count+1)*3);
      const paths=[],calls=[];
      for(let i=1;i<=count;i++){
        const parent=table[i*3];
        const name=kernel.functions[table[i*3+1]];
        paths[i]=(parent?paths[parent]+' › ':'')+name;
        calls.push({path:paths[i],n:table[i*3+2]});
      }
      e.clearTrace();
      return calls;
    }
  };
}
