// The existing 4.2 MJCF loader parses the released scene at runtime. Transfer
// its named arrays to a 3.2.7 model. Only the 3.2.7 reactor runs dynamics.
// This is specific to the primitive-only Twin dock scene without plugins.
import {exact} from '../jepa2265/simulation.js';

export async function runtime(signal){
  const r=await fetch(new URL('engine.bin',import.meta.url),{signal});
  if(!r.ok||!r.body)throw Error('Dock physics HTTP '+r.status);
  const src=await exact(r.body.pipeThrough(new DecompressionStream('gzip')),529172,
    '10f4a3bb64e1dea1b43ecff435c2abf799477ab78cd0be127c7a38b5b0eec494');
  return bind(await WebAssembly.compile(src));
}

export function bind(mod){
  const imports={};
  let m,mem;
  const symbol=ptr=>{
    const bytes=new Uint8Array(mem,ptr,64),end=bytes.indexOf(0);
    if(end<1)throw Error('Invalid model field');
    return String.fromCharCode(...bytes.subarray(0,end));
  };
  const fromJS={
    mjp_pluginCount:()=>0,
    count(key){
      const name=symbol(key),value=name==='nflexevpair'?0:Number(m[name]);
      if(!Number.isInteger(value)||value< -1||value>8388608)throw Error('Unexpected model size '+name+' '+value);
      return value;
    },
    field(key,ptr,n,width){
      const name=symbol(key);
      const A=width===8?Float64Array:width===4?Int32Array:Uint8Array;
      // Constants absent or changed in the newer parser. All scene lights
      // are directional. No geom sets solmix. Neither material flag is set.
      if(['geom_solmix','light_directional','mat_metallic','mat_roughness'].includes(name)){
        const Type=name.startsWith('mat_')?Float32Array:A;
        new Type(mem,ptr,n).fill(1);
        return;
      }
      if(name.startsWith('opt.')){
        const item=m.opt[name.slice(4)];
        const value=item?.value??item;
        if(!Number.isFinite(value)||n!==1)throw Error('Unexpected option '+name);
        new A(mem,ptr,1)[0]=value;
        return;
      }
      const array=m[name];
      if(!ArrayBuffer.isView(array)||array.length!==n)throw Error('Unexpected model array '+name+' '+n+' / '+array?.length);
      if(array.BYTES_PER_ELEMENT!==width)throw Error('Unexpected model dtype '+name+' '+width+' / '+array.BYTES_PER_ELEMENT);
      new Uint8Array(mem,ptr,n*width).set(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
    }
  };
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=fromJS[name]??(()=>{throw Error('Unsupported MuJoCo function '+name)});
  }
  const engine=new WebAssembly.Instance(mod,imports).exports;
  engine._initialize();
  mem=engine.memory.buffer;
  const f64=(fn,n)=>new Float64Array(mem,fn(),n);
  return {
    open(model){
      m=model;
      const version=engine.openWorld();
      m=null;
      if(version!==327)throw Error('Expected MuJoCo 3.2.7, got '+version);
      const qpos=f64(engine.qpos,20),ctrl=f64(engine.ctrl,6),site=f64(engine.site,3);
      return {qpos,ctrl,site,get time(){return engine.elapsed()},
        reset:engine.reset,step:engine.step,forward:engine.forward,
        warnings:()=>new Int32Array(mem,engine.warnings(),8),
        // A test can compare the 4.2 display transform against the 3.2.7
        // simulator after mj_forward. These values never enter the policy.
        geometry(){return {pos:f64(engine.geompos,3*model.ngeom),rot:f64(engine.geomrot,9*model.ngeom)}},
        contacts(){
          const p=engine.contacts();
          if(!p)throw Error('Too many contacts');
          return new Int32Array(mem,p,engine.ncon()*2);
        }};
    },
    close:engine.closeWorld
  };
}
