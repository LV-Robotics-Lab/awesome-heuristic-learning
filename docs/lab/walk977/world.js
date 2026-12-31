// One live MuJoCo state. A separate MjData holds post-integration poses for display.
import init from '../vendor/mj42/init.js';
import {verified} from '../upstream.js';

export function unpack(bytes){
  const n=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  return [JSON.parse(new TextDecoder().decode(bytes.subarray(4,n+4))),bytes.subarray(n+4)];
}

export async function asset(key,part,[size,hash],signal){
  const url=new URL('./models/'+key+'-'+part+'.bin?v='+hash.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('Cannot load '+key+' '+part);
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(bytes.byteLength!==size)throw Error('Unexpected model size');
  return unpack(new Uint8Array(await verified(bytes,hash)));
}

export async function makeWorld(signal){
  const r=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('Missing MuJoCo 4.2');
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  let current='',m,d,viewer,nv,nq,nb,H,e,J,meta,layout;
  let pulses=0,steps=0;
  const frames=[];let observer=null;
  function release(){
    for(const x of [H,e,J,viewer,d,m])if(x&&!x.isDeleted())x.delete();
    current='';
  }
  async function load(key,spec){
    if(current===key)return meta;
    const [cfg,blob]=await asset(key,'model',spec.model,signal);
    release();
    const vfs=new mj.MjVFS();
    try{
      let p=0;
      for(const [file,n] of cfg.files){
        vfs.addBuffer(file,blob.subarray(p,p+n));
        p+=n;
      }
      if(p!==blob.length)throw Error('Wrong asset layout');
      m=mj.MjModel.from_xml_string(cfg.xml,vfs);
    }finally{vfs.delete()}
    nv=m.nv;nq=m.nq;nb=m.nbody;
    if(nv!==spec.nv||nb!==spec.nbody||nv!==m.nu+6||nq!==nv+1||m.opt.timestep!==.002)throw Error('Unexpected robot configuration');
    d=new mj.MjData(m);viewer=new mj.MjData(m);
    H=new mj.DoubleBuffer(nv*nv);e=new mj.DoubleBuffer(nv);J=new mj.DoubleBuffer(3*nv);
    const names=(n,type)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+type].value,i)||'');
    meta={nq,nv,nb,parents:Array.from(m.body_parentid),nu:m.nu,nkey:m.nkey,dt:m.opt.timestep,joints:names(m.njnt,'JOINT'),bodies:names(nb,'BODY')};
    for(const key of ['body_mass','geom_bodyid','actuator_trnid','jnt_qposadr','jnt_dofadr',
      'actuator_gainprm','actuator_biasprm','actuator_biastype','actuator_gaintype',
      'actuator_forcelimited','actuator_ctrlrange','actuator_forcerange'])meta[key]=Array.from(m[key]);
    let offset=0;
    layout={};
    const size={qpos:nq,qvel:nv,ctrl:m.nu,xfrc_applied:6*nb,subtree_com:3*nb,
      xpos:3*nb,xmat:9*nb,qfrc_bias:nv,time:1,contact:128*5,initial:nq,point:3,answer:nv*nv};
    for(const [name,length] of Object.entries(size)){layout[name]=offset;offset+=length}
    Object.assign(meta,{layout,count:offset,folder:spec.folder});
    current=key;
    return meta;
  }
  function pose(){
    viewer.qpos.set(d.qpos);
    mj.mj_kinematics(m,viewer);
    const b=new Float32Array(7*nb);b.set(viewer.xpos);b.set(viewer.xquat,3*nb);return b;
  }
  function reset(settings,key,packet){
    const v=packet.getBuffer('f64');
    try{
      const params=JSON.parse(settings);
      for(const name of ['actuator_gainprm','actuator_biasprm','actuator_biastype','actuator_gaintype','actuator_forcelimited','actuator_ctrlrange']){
        m[name].set(params[name]);
        if(!m[name].every((x,j)=>x===params[name][j]))throw Error('Motor conversion '+name);
      }
      if(key>=0)mj.mj_resetDataKeyframe(m,d,key);else mj.mj_resetData(m,d);
      v.data.set(d.qpos,layout.qpos);v.data.set(d.qvel,layout.qvel);v.data.set(d.ctrl,layout.ctrl);
      frames.length=pulses=steps=0;
    }finally{v.release()}
  }
  function exec(op,packet,id=0){
    const v=packet.getBuffer('f64'),a=v.data,l=layout;
    try{
      if(op==='M'){
        mj.mj_fullM(m,d,H);a.set(H.GetView(),l.answer);return;
      }
      if(op==='diff'){
        mj.mj_differentiatePos(m,e,1,d.qpos,a.subarray(l.initial,l.initial+nq));
        a.set(e.GetView(),l.answer);return;
      }
      if(op==='jac'){
        mj.mj_jac(m,d,J,null,a.subarray(l.point,l.point+3),id);
        a.set(J.GetView(),l.answer);return;
      }
      if(op==='after'){
        d.ctrl.set(a.subarray(l.ctrl,l.ctrl+m.nu));
        d.xfrc_applied.set(a.subarray(l.xfrc_applied,l.xfrc_applied+6*nb));
        if(d.xfrc_applied[7])pulses++;
        mj.mj_step2(m,d);
        steps++;
        if(Math.abs(d.time-.002*steps)>1e-8)throw Error('MuJoCo time reset');
        a.set(d.qpos,l.qpos);a.set(d.qvel,l.qvel);a[l.time]=d.time;
        // The upstream check reads subtree_com as left by mj_step2.
        a.set(d.subtree_com,l.subtree_com);
        if(observer)observer(d);
        frames.push(pose());
        return;
      }
      if(op==='init'){
        d.qpos.set(a.subarray(l.qpos,l.qpos+nq));d.qvel.set(a.subarray(l.qvel,l.qvel+nv));
        mj.mj_forward(m,d);
      }else if(op==='before')mj.mj_step1(m,d);
      else throw Error('Unknown physics operation');
      a.set(d.qpos,l.qpos);a.set(d.qvel,l.qvel);
      for(const key of ['subtree_com','xpos','xmat','qfrc_bias'])a.set(d[key],l[key]);
      a[l.time]=d.time;
      if(d.ncon>128)throw Error('Unexpected contact count');
      if(d.ncon){
        const contacts=d.contact;
        try{
          for(let i=0;i<d.ncon;i++){
            const c=contacts.get(i),j=l.contact+i*5;
            try{a[j]=c.geom2;a[j+1]=c.dist;a.set(c.pos,j+2)}finally{c.delete()}
          }
        }finally{contacts.delete()}
      }
      return d.ncon;
    }finally{v.release()}
  }
  signal.addEventListener('abort',release,{once:true});
  return {load,reset,exec,pose,observe:f=>{observer=f},frame:()=>frames.shift(),counts:()=>({steps,pulses})};
}
