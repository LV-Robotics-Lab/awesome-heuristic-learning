// State crosses explicitly between two isolated Wasm instances. The Python
// program holds no browser handles, and does not receive a trajectory.
import {assets} from './manifest.js';
import {verified} from '../upstream.js';
import {exact} from '../jepa2265/simulation.js';
import {decode} from '../vendor/mj315/compact.js';

const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export const source='https://github.com/linjiw/g1-code-as-policy/tree/'+assets.rev+'/g1nav';
async function unpack(file,spec,signal){
  const url=new URL(file+'.bin',import.meta.url);
  url.searchParams.set('v',spec.sha.slice(0,12));
  const r=await fetch(url,{signal});
  if(!r.ok||!r.body)throw Error('G1 '+file+' HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),spec.size,spec.sha);
}
export async function bundles(signal){
  const [core,code,layouts,mesh]=await Promise.all([
    unpack('engine',assets.engine,signal).then(bytes=>WebAssembly.compile(bytes)),
    unpack('program',assets.program,signal).then(b=>JSON.parse(text(b))),
    unpack('layouts',assets.layouts,signal).then(b=>JSON.parse(text(b))),
    unpack('meshes',assets.mesh,signal).then(b=>verified(decode(b,assets.meta),assets.meta.model))
  ]);
  return {core,code,layouts,mesh};
}
const hex=s=>Uint8Array.fromHex?Uint8Array.fromHex(s):Uint8Array.from({length:s.length>>1},(_,i)=>parseInt(s.slice(2*i,2*i+2),16));
export async function model(pack,name,seed){
  const key=name+'-'+seed;
  if(!Object.hasOwn(pack.layouts.cases,key))throw Error('Unknown course or seed');
  const [spec,extra]=pack.layouts.cases[key],n=spec.m.geom.length;
  const patch=hex(pack.layouts.shared[n]),delta=hex(extra);
  if(patch.length!==delta.length)throw Error('G1 layout size mismatch');
  for(let i=0;i<delta.length;i++)patch[i]^=delta[i];
  const start=new Uint8Array(spec.model.size);
  let at=0,src=0;
  for(let i=0;i<assets.spans.length;i++){
    const [offset,size]=assets.spans[i],end=spec.offsets[i];
    start.set(patch.subarray(src,src+end-at),at);
    src+=end-at;
    start.set(pack.mesh.subarray(offset,offset+size),end);
    at=end+size;
  }
  start.set(patch.subarray(src),at);
  return {spec,start:await verified(start,spec.model.sha)};
}

export function reactor(core,py){
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(core)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:
      ()=>{throw Error('Unexpected G1 dependency '+name)};
  }
  const e=new WebAssembly.Instance(core,imports).exports;
  e._initialize();
  if(e.version()!==3013000)throw Error('Expected MuJoCo 3.13.0');
  const base=e.scratch(),cap=e.capacity(),heap=()=>py._module.HEAPU8;
  const live=new Set();
  let models=0,view=0,peak=0;
  function area(at,n,buffer=e.memory.buffer){return new Uint8Array(buffer,at,n)}
  function check(p,n){
    if(!Number.isSafeInteger(n)||n<0||p<base||p+n>base+cap)throw Error('G1 array size mismatch');
  }
  function from(a,n,off=0){
    const p=base+off;
    check(p,n);
    if(!a||a<0||a+n>heap().byteLength)throw Error('G1 input pointer');
    area(p,n).set(heap().subarray(a,a+n));
    return p;
  }
  function to(a,n,off=0){
    const p=base+off;
    check(p,n);
    if(!a||a<0||a+n>heap().byteLength)throw Error('G1 output pointer');
    heap().set(area(p,n),a);
  }
  function install(m){
    from(m,8*models);
    if(e.modelFields(1)!==models)throw Error('Unexpected model field count');
    return e.model();
  }
  function load({spec,start}){
    if(live.size)throw Error('Surviving states on reset');
    if(view)e.deleteData(view);
    const a=e.allocate(start.length);
    if(!a)throw Error('No space for G1 world');
    area(a,start.length).set(start);
    e.load(a,start.length,spec.m.geom.length,spec.m.nbvh);
    models=e.modelFields(0);
    view=e.newData();
  }
  function known(d){
    if(!live.has(d))throw Error('Invalid MuJoCo state');
    return d;
  }
  function copyIn(d,addr){
    from(addr,800);
    if(e.dataFields(known(d),1)!==100)throw Error('Unexpected input field count');
  }
  const python={
    fields(a,n){
      if(n!==e.modelFields(0))throw Error('Bad model field dimensions');
      to(a,n*8);
    },
    data(m){
      install(m);
      const d=e.newData();
      if(!d||live.has(d))throw Error('No independent data');
      live.add(d);
      peak=Math.max(peak,live.size);
      return d;
    },
    release(d){e.deleteData(known(d));live.delete(d)},
    op(op,m,d,v,n){
      install(m);known(d);
      if(op>0)copyIn(d,v);
      if(op>=0)e.execute(op,d);
      const count=e.dataFields(d,0);
      if(count>n)throw Error('Excess contacts');
      to(v,8*count);
      return count;
    },
    mat(m,d,dst){install(m);e.execute(7,known(d));to(dst,35*35*8)},
    contact(m,d,i,dst){install(m);e.contacts(known(d),i);to(dst,48)},
    jac(m,d,p,b,j1,j2,dot){
      install(m);from(p,24);e.jac(known(d),b,dot);
      if(j1)to(j1,105*8,24);
      if(j2)to(j2,105*8,108*8);
    },
    quat(op,out,a,b,dt){
      from(a,32);
      if(b)from(b,op===1?32:24,32);
      e.quat(op,dt);
      to(out,op===0?72:32,op===2?0:64);
    },
    ray(m,d,p,x,g,f,b,i,r,n,t){
      install(m);from(p,24);from(x,24*n,24);from(g,6,24+24*n);
      e.ray(known(d),n,b,f,t);
      to(r,n*8,32+24*n);to(i,n*4,32+32*n);
    },
    cost(m,q,v,p,u,o,n,t){
      const z=install(m),k=n*t*29*8;
      from(q,288);from(v,280,288);from(p,464,568);from(u,k,1032);
      check(base+1032+k,n*8);
      e.cost(z,base,base+288,base+568,base+1032,base+1032+k,n,t);
      to(o,n*8,1032+k);
    },
    simulate(m,d,address,p,u,o,n,t){
      const z=install(m),k=n*t*29*8,l=n*t*36*8;
      copyIn(d,address);from(p,464);from(u,k,464);check(base+464+k,l);
      const rc=e.simulate(z,d,base,base+464,base+464+k,n,t);
      to(o,l,464+k);
      return rc;
    }
  };
  const pose=new Float64Array(31*12);
  return {
    load,python,stats:()=>({states:live.size,peak,heap:e.memory.buffer.byteLength,python:heap().byteLength}),
    draw(q){
      if(q.length!==36)throw Error('Bad G1 pose');
      new Float64Array(e.memory.buffer,base,36).set(q);e.draw(view);
      pose.set(new Float64Array(e.memory.buffer,base,pose.length));
      return pose;
    }
  };
}
