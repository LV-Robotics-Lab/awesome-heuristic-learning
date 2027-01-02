import init from '../vendor/mj41/init.js';

// The indexed stream contains every original float32 vertex, in face order.
// The MuJoCo STL compiler rebuilds normals. See tools/olympics/build.py.
function populate(fs,meshes,indexed){
  fs.mkdir('/assets');
  let offset=0;
  for(const [file,n,count] of meshes){
    const stl=new Uint8Array(84+count*50);
    new DataView(stl.buffer).setUint32(80,count,true);
    const faces=new Uint16Array(indexed.buffer,offset+12*n,count*3);
    for(let j=0;j<count;j++){
      for(let k=0;k<3;k++){
        const start=offset+12*faces[3*j+k];
        stl.set(indexed.subarray(start,start+12),96+j*50+k*12);
      }
    }
    fs.writeFile('/'+file,stl,{canOwn:true});
    offset+=12*n+6*count;
  }
  if(offset!==indexed.byteLength)throw Error('Incomplete Unitree mesh stream');
}

function renderParts(model,meta,shell){
  const parts=[];
  let at=0;
  for(let i=0;i<model.ngeom;i++){
    const body=model.geom_bodyid[i];
    const rgba=Array.from(model.geom_rgba.subarray(i*4,i*4+4));
    const mat=model.geom_matid[i];
    if(mat>=0)rgba.splice(0,4,...model.mat_rgba.subarray(mat*4,mat*4+4));
    const part={body,name:meta.names.geom[i],type:model.geom_type[i],pos:model.geom_pos.slice(i*3,i*3+3),
      quat:model.geom_quat.slice(i*4,i*4+4),size:model.geom_size.slice(i*3,i*3+3),rgba};
    if(!body){if(rgba[3]>.01)parts.push(part);continue}
    if(model.geom_group[i]!==2||part.type!==7)continue;
    const [nv,nf]=meta.shell[i];
    part.vertices=new Float32Array(shell.buffer,at,3*nv);
    at+=12*nv;
    part.indices=new Uint16Array(shell.buffer,at,3*nf);
    at=(at+6*nf+3)&~3;
    parts.push(part);
  }
  if(at!==shell.byteLength)throw Error('Truncated G1 surface mesh');
  return parts;
}

export async function world(meta,wasmBinary,xml,indexed,shell){
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.1.0')throw Error('Expected MuJoCo 4.1.0');
  populate(mj.FS,meta.meshes,indexed);
  mj.FS.writeFile('/track.xml',xml);
  const m=mj.MjModel.from_xml_path('/track.xml');
  for(const [k] of meta.meshes)mj.FS.unlink('/'+k);
  for(const k of ['nq','nu','nbody','ngeom','nsite','nv','nsensordata'])
    if(m[k]!==meta[k])throw Error('Unexpected G1 '+k);
  const scene={parts:renderParts(m,meta,shell),names:meta.names.body,actuators:meta.names.actuator,geoms:meta.names.geom};
  const d0=new mj.MjData(m),d1=new mj.MjData(m),view=new mj.MjData(m);
  const {nu,nq,nv,nbody:n,nsite:ns,nsensordata:nr}=meta;
  const fields={qpos:[nq],qvel:[nv],qacc:[nv],ctrl:[nu],xpos:[n,3],xmat:[n,9],xipos:[n,3],
    subtree_com:[n,3],cvel:[n,6],site_xpos:[ns,3],sensordata:[nr],actuator_force:[nu],
    actuator_velocity:[nu],clock:[2],contacts:[128,6]};
  const slots=meta.slots={};
  let size=0;
  for(const [key,shape] of Object.entries(fields)){
    const start=size;size+=shape.reduce((a,b)=>a*b,1);slots[key]=[start,size,shape];
  }
  meta.size=size;
  const read=Object.keys(fields).filter(k=>k!=='clock'&&k!=='contacts');
  const ground=['track_floor','track_substrate'].map(k=>meta.names.geom.indexOf(k));
  let mu;
  function set_friction(i,x){
    if(i&&x!==mu)throw Error('The two lanes must share friction');
    mu=x;
    for(const g of ground)m.geom_friction[g*3]=x;
  }
  function execute(i,op,target){
    const py=target.getBuffer('f64');
    try{
      const b=py.data,d=i?d1:d0;
      if(b.length!==size)throw Error('Unexpected G1 state size');
      const set=k=>d[k].set(b.subarray(slots[k][0],slots[k][1]));
      if(op==='reset')mj.mj_resetData(m,d);
      else if(op==='forward'){set('qpos');set('qvel');set('ctrl');mj.mj_forward(m,d)}
      else if(op==='step'){set('ctrl');d.xfrc_applied.fill(0);mj.mj_step(m,d)}
      else throw Error('Unknown integration request');
      for(const key of read)b.set(d[key],slots[key][0]);
      const count=d.ncon;
      b[slots.clock[0]]=d.time;b[slots.clock[0]+1]=count;
      if(count>128)throw Error('Too many G1 contacts');
      if(count){
        const contacts=d.contact;
        try{
          for(let j=0;j<count;j++){
            const c=contacts.get(j),at=slots.contacts[0]+j*6;
            try{
              b[at]=c.geom1;b[at+1]=c.geom2;b[at+2]=c.dist;b.set(c.pos,at+3);
            }finally{c.delete()}
          }
        }finally{contacts.delete()}
      }
    }finally{py.release()}
  }
  function pose(i){
    // Derived coordinates after mj_step lag qpos by one substep. A separate
    // kinematics pass gives the displayed runner its exact integrated pose.
    view.qpos.set((i?d1:d0).qpos);mj.mj_kinematics(m,view);
    const p=new Float32Array(n*7);p.set(view.xpos);p.set(view.xquat,n*3);
    return p;
  }
  return {scene,pose,api:{layout:JSON.stringify(meta),execute,set_friction}};
}
