// Version the wrapper and the JS/Wasm pair independently of site-wide URLs.
import {solver} from '../vendor/mj330/index.js?v=e1890acd';
import {exact} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';

async function open(name,meta,signal){
  const reply=await fetch(new URL('./'+name+'.bin?v='+meta.sha,import.meta.url),{signal});
  if(!reply.ok)throw Error('Panda '+name+' HTTP '+reply.status);
  const data=await exact(reply.body.pipeThrough(new DecompressionStream('gzip')),meta.size,meta.sha);
  const len=new DataView(data.buffer).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(data.subarray(4,4+len)));
  return [info,data.subarray(4+((len+3)&~3))];
}

function unpack([meta,bytes]){
  const mesh={},data=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
  let off=0;
  for(const [key,{n,f,lo,step}] of Object.entries(meta)){
    const xyz=new Float32Array(n*3),ix=new Uint16Array(f*3);
    for(let k=0;k<3;k++){
      let a=0;
      for(let j=0;j<n;j++){
        a=(a+data[off++])&65535;
        xyz[j*3+k]=lo[k]+step[k]*a;
      }
    }
    let a=0;
    for(let j=0;j<ix.length;j++){
      a=(a+data[off++])&65535;
      if(a>=n)throw Error('Panda mesh index outside array');
      ix[j]=a;
    }
    mesh[key]={xyz,ix};
  }
  if(off!==data.length)throw Error('Panda visual layout mismatch');
  return mesh;
}

export async function assets(task,signal){
  if(!Object.hasOwn(fixtures.models,task))throw Error('Unknown Panda program');
  const [engine,[cfg,samples],[parts,content],triangles]=await Promise.all([
    solver(signal),open(task,fixtures.models[task],signal),
    open('meshes',fixtures.physics,signal),open('arm',fixtures.visual,signal)
  ]);
  if(samples.byteLength!==8*cfg.count*cfg.columns.length)throw Error('Panda reset layout');
  const rows=new Float64Array(samples.slice().buffer);
  const fs=engine.FS;
  fs.mkdir('/rs');
  for(const [file,[start,n]] of Object.entries(parts))
    fs.writeFile('/rs/'+file,content.subarray(start,start+n));
  const meshes=unpack(triangles);
  const start=seed=>{
    const at=seed-300000;
    if(!Number.isInteger(at)||at<0||at>=cfg.count)throw Error('Invalid held-out seed');
    const values=Float64Array.from(cfg.defaults);
    cfg.columns.forEach((column,k)=>{values[column]=rows[at*cfg.columns.length+k]});
    return values;
  };
  function load(cube){
    const xml=cube?cfg.xml.replaceAll('@CUBE@',cube.join(' ')):cfg.xml;
    fs.writeFile('/rs/workcell.xml',xml);
    const mj=engine.load('/rs/workcell.xml'),m=mj.model;
    if(m.nq!==cfg.nq||m.nv!==cfg.nv||m.nu!==9||m.nbody!==cfg.nb||
       m.ngeom!==cfg.ngeom||m.opt.timestep!==.002||!mj.mj_step1||
       cfg.bodies.some((b,i)=>b!==m.bodyName(i)))throw Error('Unexpected robosuite model');
    return mj;
  }
  return {cfg,meshes,start,load};
}
