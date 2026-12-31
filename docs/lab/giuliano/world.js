import {verified} from '../upstream.js';
import {hashes} from './manifest.js';

const decode=raw=>new TextDecoder('utf-8',{fatal:true}).decode(raw);

async function bytes(name,signal){
  const response=await fetch(new URL(name,import.meta.url),{signal});
  if(!response.ok)throw Error(name+' · HTTP '+response.status);
  const raw=name.endsWith('.bin')?
    await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():
    await response.arrayBuffer();
  return verified(raw,hashes[name]);
}
export async function text(name,signal){
  return decode(await bytes(name,signal));
}

async function physics(signal){
  const module=new WebAssembly.Module(await bytes('engine.bin',signal)),imports={};
  for(const {module:ns,name} of WebAssembly.Module.imports(module)){
    (imports[ns]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{
      throw Error('Unsupported MuJoCo call '+name);
    };
  }
  return ()=>{
    const e=new WebAssembly.Instance(module,imports).exports;
    e._initialize();
    return e;
  };
}

export async function assets(signal){
  const [engine,raw]=await Promise.all([physics(signal),text('seeds.bin',signal)]);
  const seeds=JSON.parse(raw),models=new Map();
  return async({task='recovery',shift=1,layout=0}={})=>{
    const seed=seeds[task]?.[shift]?.[layout];
    if(typeof seed!=='string'||!/^[0-9]{19}$/.test(seed))throw Error('Invalid start');
    const side=task==='pod'?seeds.side[shift][layout]:1;
    const file=side===-1?'pod-left.bin':task+'.bin';
    if(!models.has(file))models.set(file,await bytes(file,signal));
    const scene=models.get(file),length=new DataView(scene).getUint32(0,true);
    const spec=JSON.parse(decode(new Uint8Array(scene,4,length)));
    if(task!==spec.task||side!==spec.side)throw Error('Unexpected scene');
    return new World(engine(),spec,new Uint8Array(scene,length+4),{task,shift,seed,layout});
  };
}

function copy(out,proxy,type='f64'){
  const buffer=proxy.getBuffer(type);
  try{
    if(buffer.data.length!==out.length||!buffer.c_contiguous)throw Error('Array shape');
    out.set(buffer.data);
  }finally{buffer.release()}
}

// Model geometry and joint layout come from the matching MJB. All poses,
// observation images, contacts and control values are created in this run.
class World {
  constructor(e,spec,model,start){
    this.e=e;this.spec=spec;this.start=start;
    const p=e.alloc(model.length);
    if(!p)throw Error('MJB allocation');
    new Uint8Array(e.memory.buffer,p,model.length).set(model);
    const {nq,nu,nbody:nb,ngeom:ng}=spec;
    if(e.start(p,model.length)!==337||e.dt()!==.002||e.nq()!==nq||e.nu()!==nu||e.ngeom()!==ng)
      throw Error('Expected MuJoCo 3.3.7 template');
    const vector=(key,n)=>new Float64Array(e.memory.buffer,e[key](),n);
    const data=this.data={qpos:vector('qpos',nq),ctrl:vector('ctrl',nu),
      xpos:vector('xpos',nb*3),xmat:vector('xmat',nb*9),
      geom_xpos:vector('geom_xpos',ng*3),geom_xmat:vector('geom_xmat',ng*9),
      body_pos:vector('positions',nb*3),get time(){return e.elapsed()}};
    const renderState={time:-1,qpos:vector('qdraw',nq),xpos:vector('pdraw',ng*3),xmat:vector('rdraw',ng*9)};
    this.mj={renderState,mj_fwdPosition(){e.view()}};
    this.visual={meshes:{},shapes:spec.geom_type.map((type,i)=>({
      i,type,name:spec.geoms[i],body:spec.bodies[spec.geom_bodyid[i]],
      size:spec.geom_size[i],color:spec.geom_rgba[i]
    }))};
    const items=this.items=['letters','recovery'].includes(start.task)?4:start.task==='pod'?1:2;
    const id=name=>spec.bodies.indexOf(name);
    this.begin=()=>{
      e.reset();this.tick=0;this.pixels=null;
      if(e.audit(items,id('visitor'),Math.max(id('cup'),id('case')),
        ...['Lmpad','Lppad','Rmpad','Rppad'].map(name=>spec.geoms.indexOf(name))))
        throw Error('Unexpected gripper geometry');
    };
    // Both heaps stay private. Copy only the relevant array at a sensor,
    // physical integration or final audit boundary.
    const row=(key,k,t)=>vector(key,t*k);
    this.field=key=>{
      switch(key){
        case 'trace':return row('trace',nq,this.tick);
        case 'loads':return row('loads',items*5*8,this.tick);
        case 'contacts':return new Int32Array(e.memory.buffer,e.contacts(),this.tick*5*items);
        case 'illegal':return new Int32Array(e.memory.buffer,e.illegal(),ng*ng);
        default:return data[key];
      }
    };
    const mesh={};
    function stage(key,input,Type,type,n){
      if(!mesh[key]){
        const ptr=e.alloc(n*Type.BYTES_PER_ELEMENT);
        if(!ptr)throw Error('Mesh allocation');
        mesh[key]=new Type(e.memory.buffer,ptr,n);
      }
      copy(mesh[key],input,type);
      return mesh[key].byteOffset;
    }
    this.api={
      field:this.field,warnings:e.warnings,worst:e.worst,elapsed:e.elapsed,
      initialize:(positions,qpos,ctrl)=>{
        copy(data.body_pos,positions);copy(data.qpos,qpos);copy(data.ctrl,ctrl);e.forward();
      },
      record:(t,ctrl)=>{
        if(t!==this.tick)throw Error('Unexpected control time');
        copy(data.ctrl,ctrl);
        if(e.record(t))throw Error('Audit bounds');
        this.tick++;
      },
      raster:(xyz,tri,colors,vertices,faces)=>{
        const p=e.raster(stage('xyz',xyz,Float64Array,'f64',vertices*3),vertices,
          stage('tri',tri,Int32Array,'i32',faces*3),faces,
          stage('rgb',colors,Uint8Array,'u8',faces*3));
        if(!p)throw Error('Sensor mesh');
        if(data.qpos.byteLength===0)throw Error('Unexpected memory growth');
        return this.pixels=new Uint8Array(e.memory.buffer,p,1320*960*3);
      }
    };
  }
}
