import {suite} from './models.js';
import {cores} from './solver.js';
import {read,text} from './assets.js';
import {verified} from '../upstream.js';
import {nativeFMA} from '../vendor/fma.js';

const constructors={char:Uint8Array,mjtByte:Uint8Array,mjtNum:Float64Array,
  int:Int32Array,float:Float32Array,mjtSize:BigInt64Array};
const dtypes={char:'u1',mjtByte:'u1',mjtNum:'f8',int:'i4',float:'f4'};
const tokens=s=>s.trim().split(/\s+/);
const mutable=tokens('actuator_biasprm actuator_forcerange actuator_gear pair_friction');
const changed=tokens('body_pos cam_pos cam_quat light_diffuse light_dir light_specular ambient pair_solref pair_solimp');
const modelFields=tokens('names numeric_adr numeric_size numeric_data actuator_ctrlrange actuator_gainprm '+
  'body_invweight0 body_parentid cam_intrinsic cam_resolution dof_damping dof_frictionloss '+
  'geom_bodyid geom_pos geom_size geom_contype geom_conaffinity geom_margin geom_gap jnt_qposadr jnt_dofadr '+
  'jnt_range pair_geom1 pair_geom2 pair_margin pair_gap qpos0');
const names=tokens('body geom jnt site actuator tendon pair numeric cam').map(k=>'name_'+k+'adr');

function share(e,descriptor){
  const {sizes,m,d}=descriptor;
  const all={},abi={bytes:0,sizes,m:{},d:{}};
  function add(group,name){
    const x=descriptor[group][name];
    if(!x)throw Error('Missing MuJoCo field '+name);
    const [ptr,n,c,t]=x;
    const u=abi.bytes=(abi.bytes+7)&~7;
    abi[group][name]=[u,dtypes[t],n,c];
    const length=n*c*constructors[t].BYTES_PER_ELEMENT;
    abi.bytes+=length;
    all[name]={ptr,u,length};
  }
  for(const name of [...names,...modelFields,...changed,...mutable])add('m',name);
  for(const name of Object.keys(d))if(d[name])add('d',name);
  const fields=Object.values(all);
  const inputs=mutable.concat('ctrl').map(n=>all[n]);
  const in0=changed.concat(['qpos','qvel','xfrc_applied']).map(n=>all[n]);
  const outputs=Object.keys(abi.d).filter(n=>n!=='metrics'&&n!=='contacts').map(n=>all[n]);
  const {contacts,metrics}=all;
  function fromWasm(out,mem,f,n=f.length){out.set(mem.subarray(f.ptr,f.ptr+n),f.u)}
  function toWasm(src,mem,f){mem.set(src.subarray(f.u,f.u+f.length),f.ptr)}
  let configured=false;
  return {
    abi:JSON.stringify(abi),
    copy(proxy){
      const target=proxy.getBuffer('u8');
      try{
        const mem=new Uint8Array(e.memory.buffer);
        for(const f of fields)fromWasm(target.data,mem,f);
      }finally{target.release()}
    },
    advance(op,proxy){
      const io=proxy.getBuffer('u8');
      try{
        const buf=io.data;
        let mem=new Uint8Array(e.memory.buffer);
        if(op===0||!configured)for(const f of in0)toWasm(buf,mem,f);
        // The slip solver sets per-pair compliance after the reset's first forward.
        if(op===1&&!configured)configured=true;
        if(op!==1)for(const f of inputs)toWasm(buf,mem,f);
        const n=e.advance(op);
        if(n<0)throw Error('MuJoCo snapshot bound');
        if(mem.buffer!==e.memory.buffer)mem=new Uint8Array(e.memory.buffer);
        // update_transmissions uses the tendon lengths *after* fwdPosition in each tick.
        if(op===1)fromWasm(buf,mem,all.ten_length);
        else for(const f of outputs)fromWasm(buf,mem,f);
        const nefc=new Float64Array(e.memory.buffer,metrics.ptr,3)[2];
        fromWasm(buf,mem,metrics,(16+nefc)*8);
        fromWasm(buf,mem,contacts,n*17*8);
      }finally{io.release()}
    },
    jac(body,x,y,z,proxy){
      const ptr=e.jacobian(body,x,y,z);
      const dst=proxy.getBuffer('f64');
      try{dst.data.set(new Float64Array(e.memory.buffer,ptr,3*sizes.nv))}finally{dst.release()}
    },
    force(index,proxy){
      const ptr=e.wrench(index);
      const dst=proxy.getBuffer('f64');
      try{dst.data.set(new Float64Array(e.memory.buffer,ptr,6))}finally{dst.release()}
    }
  };
}

export async function physics(signal,scalar=false){
  const core=(!scalar&&nativeFMA())?'simd':'solver';
  const [data,code]=await Promise.all([
    read('models.bin',suite,signal),read(core+'.bin',cores[core],signal)]);
  const n=new DataView(data.buffer).getUint32(0,true),offset=4+((n+3)&~3);
  const records=JSON.parse(text(data.subarray(4,4+n)));
  const mod=await WebAssembly.compile(code),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  return {core,async create(index){
    const rec=records[index];
    if(!rec||rec.label!==suite.cases[index].label)throw Error('Unknown case');
    const ptr=e.reserve(rec.size);
    if(!ptr)throw Error('Model allocation');
    const dst=new Uint8Array(e.memory.buffer,ptr,rec.size);
    let next=0;
    for(const [start,len] of rec.ranges){
      dst.set(data.subarray(offset+start,offset+start+len),next); next+=len;
    }
    if(next!==dst.byteLength)throw Error('Incomplete MJB');
    await verified(dst,rec.digest);
    if(e.create(rec.size)!==3006000)throw Error('MuJoCo 3.6.0 scene initialization');
    const p=e.describe();
    if(!p)throw Error('Missing ABI');
    const desc=new Uint8Array(e.memory.buffer,p,65536);
    const abi=JSON.parse(text(desc.subarray(0,desc.indexOf(0))));
    function view(key,group='m'){
      const [addr,rows,cols,type]=abi[group][key];
      return new constructors[type](e.memory.buffer,addr,rows*cols);
    }
    function scene(id){
      const pos=e.view(id);
      if(!pos)throw Error('Unknown camera or invalid scene '+id);
      const len=new Float32Array(e.memory.buffer,pos,1)[0];
      return new Float32Array(e.memory.buffer,pos,128+32*len);
    }
    return {rec,view,scene,abi,api:share(e,abi)};
  }};
}
