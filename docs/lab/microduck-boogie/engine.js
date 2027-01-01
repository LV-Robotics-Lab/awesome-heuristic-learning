// One solver per gear configuration. Every new run reinstates the source
// model arrays without calling mj_setConst after randomization (as in sim.py).
import open from '../g1-cem-walk/mujoco.js';
import {meta} from '../g1-cem-walk/manifest.js';
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {files,validMesh} from '../microduck-repair/assets.js';
import {pin} from './pin.js';

async function bank(url,size,digest){
  const r=await fetch(url);
  if(!r.ok)throw Error('Asset request failed · '+r.status);
  const b=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(b.byteLength!==size)throw Error('Asset length mismatch');
  await verified(b,digest);
  return b;
}
export async function sources(){
  const b=await bank(new URL('source.bin',import.meta.url),pin.size,pin.sha);
  const info=JSON.parse(new TextDecoder().decode(b));
  for(const k of ['boogie.py','sim.py','run.py'])await verified(new TextEncoder().encode(info.files[k]).buffer,pin.pins[k]);
  return info;
}
async function physics(){
  const [path,n,digest]=meta.wasm;
  const wasmBinary=await bank(new URL('../g1-cem-walk/'+path,import.meta.url),n,digest);
  const mj=await open({wasmBinary});
  if(mj.mj_versionString()!=='3.10.0')throw Error('Expected MuJoCo 3.10.0');
  return mj;
}

class World {
  constructor(mj,meshes,config){
    this.mj=mj;
    this.worlds=new Map();
    const root='/boogie/',fs=mj.FS,vfs=new mj.MjVFS();
    fs.mkdirTree(root+'assets');
    try{
      for(const name of files)fs.writeFile(root+'assets/'+name,new Uint8Array(meshes.get(name)));
      for(const [name,src] of Object.entries(config.worlds)){
        fs.writeFile(root+name,src.xml);
        const m=mj.MjModel.from_xml_path(root+name,vfs);
        fs.unlink(root+name);
        if(m.nbody!==src.nbody||m.nq!==src.shape[0][1]||m.nv!==src.nv||m.nu!==src.nu)
          throw Error('Microduck shape mismatch');
        const d=new mj.MjData(m);
        m.dof_armature.set(src.model.dof_armature);
        const opt=m.opt;opt.timestep=src.timestep;
        if(m.opt.timestep!==.005)throw Error('Timestep mismatch');
        mj.mj_setConst(m,d);
        this.worlds.set(name,{m,d,src});
      }
    }finally{
      for(const name of files)fs.unlink(root+'assets/'+name);
      vfs.delete();
    }
  }
  move(name,op,x){
    const {m,d,src}=this.worlds.get(name),mj=this.mj;
    const ref=x.getBuffer('f64');
    try{
      const v=ref.data;
      let p=0;
      const put=(a,key)=>{
        const to=a[key];to.set(v.subarray(p,p+to.length));p+=to.length;
      };
      put(m,'dof_frictionloss');put(m,'dof_damping');
      if(op===0){
        put(m,'body_mass');put(m,'body_ipos');put(m,'geom_friction');
        mj.mj_resetData(m,d);
      }else if(op===1){
        put(d,'qpos');mj.mj_forward(m,d);
      }else{
        put(d,'qpos');put(d,'ctrl');mj.mj_step(m,d);
      }
      if(p!==v.length)throw Error('Unexpected parameter count');
    }finally{ref.release()}
    const nefc=d.nefc,k=op===1?d.ncon:0;
    const size=3+src.shape.reduce((s,[,n])=>s+n,0)+3*nefc+3*k;
    if(!this.out||this.out.length<size)this.out=new Float64Array(size+1024);
    const out=this.out;
    out[0]=d.time;out[1]=nefc;out[2]=k;
    let p=3;
    for(const [key,n] of src.shape){
      const values=d[key];
      if(values.length!==n)throw Error('Reading '+key);
      out.set(values,p);p+=n;
    }
    if(nefc)for(const key of ['efc_id','efc_type','efc_force']){
      const values=d[key];
      if(values.length<nefc)throw Error('Reading '+key);
      out.set(values.subarray(0,nefc),p);p+=nefc;
    }
    if(k){
      const contacts=d.contact;
      for(let i=0;i<k;i++){
        const c=contacts.get(i);
        out[p++]=c.geom1;out[p++]=c.geom2;out[p++]=c.dist;c.delete();
      }
      contacts.delete();
    }
    return out.subarray(0,p);
  }
}

export async function engine(meshes){
  if(typeof document!=='undefined')throw Error('Use a dedicated worker');
  for(const name of files)await validMesh(name,meshes.get(name));
  const [mj,info,py,bridge]=await Promise.all([physics(),sources(),runtime(),
    fetch(new URL('bridge.py',import.meta.url)).then(r=>{if(!r.ok)throw Error('bridge.py '+r.status);return r.text()})]);
  const world=new World(mj,meshes,info);
  py.registerJsModule('duck_io',{move:world.move.bind(world)});
  py.FS.mkdirTree('/dance');
  py.FS.writeFile('/dance/config.json',JSON.stringify(info));
  py.runPython(bridge);
  const start=py.globals.get('start'),next=py.globals.get('next_frame');
  return {reset(seed,mode){return JSON.parse(start(seed,mode))},
    advance(ticks,detail=true){return JSON.parse(next(ticks,detail))},
    source:info.files,worlds:info.worlds};
}
