// Two independent MjData instances share a model. Restore both mutable arrays
// of the selected actuator model before mj_forward and *every* 5 ms substep.
import open from '../q4flight/mj.js';
import {runtime} from '../jepa2265/source.js';
import {files,validMesh,source} from './assets.js';

class World {
  constructor(mj,meshes){
    this.mj=mj;
    this.vfs=new mj.MjVFS();
    for(const name of files)this.vfs.addBuffer('assets/'+name,new Uint8Array(meshes.get(name)));
    this.force=new mj.DoubleBuffer(6);
    this.data=[];
  }
  use(env,meta){
    if(this.env===env)return;
    this.env='';
    for(const d of this.data)d.delete();
    this.data=[];
    this.m?.delete();this.m=null;
    const mj=this.mj,m=this.m=mj.MjModel.from_xml_string(meta.xml,this.vfs);
    this.data=[new mj.MjData(m),new mj.MjData(m)];
    mj.mj_setConst(m,this.data[0]);
    if(m.nq!==meta.shape[0][1]||m.nbody!==meta.names.body.length||m.ngeom!==meta.names.geom.length||m.nu!==15)
      throw Error('Compiled model shape mismatch');
    this.meta=meta;
    this.env=env;
  }
  state(d){
    const n=d.nefc,k=d.ncon;
    const items=this.meta.shape;
    const size=10+items.reduce((s,[,v])=>s+v,0)+3*n+8*k;
    if(!this.buf||this.buf.length<size)this.buf=new Float64Array(size+1024);
    const a=this.buf;
    a[0]=d.time;a[1]=n;a[2]=k;
    const warnings=d.warning; // MjData owns the vector. Only delete the seven copies.
    for(let i=0;i<7;i++){
      const w=warnings.get(i);
      a[3+i]=w.number;w.delete();
    }
    let off=10;
    for(const [key,count] of items){
      const values=d[key];
      if(values.length!==count)throw Error('Unexpected length for '+key);
      a.set(values,off);off+=count;
    }
    if(n)for(const key of ['efc_id','efc_type','efc_force']){
      const values=d[key];
      if(values.length<n)throw Error('Missing solver data '+key);
      a.set(values.subarray(0,n),off);off+=n;
    }
    if(k){
      const contacts=d.contact;
      for(let i=0;i<k;i++){
        const c=contacts.get(i);
        a[off++]=c.geom1;a[off++]=c.geom2;c.delete();
        this.mj.mj_contactForce(this.m,d,i,this.force);
        a.set(this.force.GetView(),off);off+=6;
      }
      contacts.delete();
    }
    return a.subarray(0,size);
  }
  advance(side,op,x){
    const m=this.m,d=this.data[side],mj=this.mj;
    const ref=x.getBuffer('f64');
    try{
      const raw=ref.data;
      m.dof_frictionloss.set(raw.subarray(0,m.nv));
      m.dof_damping.set(raw.subarray(m.nv,2*m.nv));
      if(op===0)mj.mj_resetDataKeyframe(m,d,raw[2*m.nv]);
      else{
        d.ctrl.set(raw.subarray(2*m.nv,2*m.nv+m.nu));
        if(op===1){
          d.qpos.set(raw.subarray(2*m.nv+m.nu));d.qvel.fill(0);d.time=0;
          mj.mj_forward(m,d);
        }else mj.mj_step(m,d);
      }
    }finally{ref.release()}
    return this.state(d);
  }
}
export async function engine(meshes){
  if(typeof document!=='undefined')throw Error('Use a dedicated worker');
  for(const name of files)await validMesh(name,meshes.get(name));
  const {worlds,programs,files:modules,bridge}=await source();
  const mj=await open(), world=new World(mj,meshes);
  const py=await runtime();
  py.registerJsModule('duck_io',{advance:world.advance.bind(world)});
  py.FS.mkdirTree('/duck/duck_lab/v2');
  for(const [path,code] of Object.entries(modules))py.FS.writeFile('/duck/'+path,code);
  py.FS.writeFile('/duck/config.json',JSON.stringify({
    worlds:Object.fromEntries(Object.entries(worlds).map(([name,{xml,...data}])=>[name,data])),
    programs:Object.fromEntries(Object.entries(programs).map(([name,{source}])=>[name,source]))
  }));
  py.runPython(bridge);
  const reset=py.globals.get('reset_game'),step=py.globals.get('step_game');
  return {
    start({env,job,test,seed,trace=true,audit=false}){
      world.use(env,worlds[env]);
      return JSON.parse(reset(env,job,test,seed,trace,audit));
    },
    next:n=>JSON.parse(step(n)),
    numpy:py.runPython('np.__version__'), python:py.runPython('sys.version.split()[0]')
  };
}
