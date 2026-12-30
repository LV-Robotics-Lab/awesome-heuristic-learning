// Each trial owns the real MuJoCo 4.1.0 model. No states, images or commands
// are part of the asset pack. Foreloop sources stay at their pinned origin.
import init from '../vendor/mj41/init.js';
import {exact,fixed,pinned} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';

export const source='https://github.com/KenWuqianghao/jepa-letters/blob/6cfcd3618db84fabcf90656a986b2e806506cc4f/policy.py';
const repo='Foreloop-Lab/INTACT-zero-reproduce',rev='cd96ed3ccd8d9ee9adedebad657a0eefb8f1c61b';
const manifest='53fcbf0df3efb48a0eecd2ba414d48459ea724e8a73bf8941379c17063f56bf1';
export const at=file=>new URL(file,import.meta.url);
export const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);

async function unzip(file,spec,signal){
  const r=await fetch(at(file),{signal});
  if(!r.ok||!r.body)throw Error(file+' HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),spec.size,spec.sha);
}

async function modelAssets(files,signal){
  const wasm=await unzip('../vendor/mj41/mujoco.bin',files.engine,signal);
  const mj=await init({wasmBinary:wasm});
  if(mj.mj_versionString()!=='4.1.0')throw Error('Expected MuJoCo 4.1.0');
  const obj=await unzip('piper.bin',files.mesh,signal);
  mj.FS.mkdir('/assets');mj.FS.mkdir('/assets/meshes');
  let at=0;
  for(const [name,n] of files.mesh.parts){
    mj.FS.writeFile('/assets/meshes/'+name,obj.subarray(at,at+n));
    at+=n;
  }
  if(at!==obj.length)throw Error('PiPER mesh layout');
  return mj;
}

async function surface(files,signal){
  const bytes=await unzip('geometry.bin',files.view,signal);
  const {counts,order,full}=files.view;
  let offset=0;
  const blocks=counts.map(n=>{
    const block=new Float32Array(bytes.buffer,offset,6*n);
    offset+=block.byteLength;
    return block;
  });
  if(offset!==bytes.length)throw Error('Drawing layout');
  const drawing=new Float32Array(159108*11),meshes={};
  let w=0;
  for(const [id,i,role,r,g,b] of order){
    const block=blocks[id];
    const v=new Float32Array(block.length/2);
    for(let j=0;j<block.length;j+=6){
      v[j/2]=block[j];v[j/2+1]=block[j+1];v[j/2+2]=block[j+2];
      for(let a=0;a<6;a++)drawing[w++]=block[j+a];
      drawing[w++]=i;drawing[w++]=role;drawing[w++]=r;drawing[w++]=g;drawing[w++]=b;
    }
    if(!meshes[id])meshes[id]={v,f:Uint32Array.from({length:v.length/3},(_,j)=>j)};
  }
  await verified(new Uint8Array(drawing.buffer),full);
  return {drawing,meshes,order};
}

export async function assets(signal){
  const files=JSON.parse(await fixed(at('files.json'),manifest,signal));
  const upstream=Promise.all(Object.entries(files.upstream).map(async([path,spec])=>{
    try{return [path,await pinned({repo,rev,path,...spec},signal)]}
    catch(e){throw Error('Foreloop / '+path+' · '+e.message)}
  })).then(Object.fromEntries);
  const [mj,geometry,remote,compact,formatted]=await Promise.all([
    modelAssets(files,signal),surface(files,signal),upstream,
    fixed(at('policy.py.txt'),files.fixed['policy.py'],signal),
    fixed(at('readable.py.txt'),files.fixed['readable.py'],signal)
  ]);
  signal.throwIfAborted();
  mj.FS.writeFile('/assets/letters.xml',remote['assets/letters.xml']);
  return {mj,geometry,remote,compact,formatted};
}

// The driver updates its own data. Orbiting or rendering the spectator
// cannot touch the physics state, controller image or warm start.
export function world({mj,geometry}){
  const m=mj.MjModel.from_xml_path('/assets/letters.xml');
  if(!m||m.nq!==44||m.nu!==16||m.ngeom!==102||m.neq||m.nmocap||m.opt.timestep!==.0025)
    throw Error('Foreloop scene mismatch');
  const d=new mj.MjData(m),view=new mj.MjData(m);
  const names=(kind,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,kind.value,i)||'');
  const bodies=names(mj.mjtObj.mjOBJ_BODY,m.nbody);
  const geoms=names(mj.mjtObj.mjOBJ_GEOM,m.ngeom);
  const bids=Array.from({length:4},(_,i)=>bodies.indexOf('letter'+i));
  const views=['head','wrist0','wrist1'].map(k=>mj.mj_name2id(m,mj.mjtObj.mjOBJ_CAMERA.value,k));
  if([...bids,...views].some(i=>i<0))throw Error('Missing body or camera');
  const meta=JSON.stringify({bodies,geoms,nq:m.nq,nv:m.nv,nu:m.nu,neq:m.neq,nmocap:m.nmocap,
    ngeom:m.ngeom,nbody:m.nbody,nsite:m.nsite,
    geom_rgba:Array.from(m.geom_rgba),geom_bodyid:Array.from(m.geom_bodyid),
    geom_contype:Array.from(m.geom_contype),body_mass:Array.from(m.body_mass)});
  // The spectator uses a cutaway view. Leave the back wall in the RGB
  // pass, show the actual table and allow an unobstructed reverse angle.
  const shapes=geometry.order.filter(row=>row[2]!==1).map(([mesh,i,role,r,g,b])=>{
    const body=bodies[i<m.ngeom?m.geom_bodyid[i]:bids[i-m.ngeom]];
    // A lighter arm finish makes the fingers readable in the spectator only.
    const rgb=role===2?(r<.18?[.23,.27,.31]:[.39,.45,.50]):role===3?[.16,.20,.21]:[r,g,b];
    if(role===2&&m.geom_type[i]===7){
      const n=m.geom_dataid[i],start=3*m.mesh_vertadr[n],faces=3*m.mesh_faceadr[n];
      mesh='obj'+n;
      if(!geometry.meshes[mesh])geometry.meshes[mesh]={
        v:Float32Array.from(m.mesh_vert.subarray(start,start+3*m.mesh_vertnum[n])),
        f:Uint32Array.from(m.mesh_face.subarray(faces,faces+3*m.mesh_facenum[n]))
      };
    }
    return {i,mesh,type:7,body,name:geoms[i]||body,size:[1,1,1],color:[...rgb,1]};
  });
  const n=m.ngeom+4,viewP=new Float32Array(n*3),viewR=new Float32Array(n*9);
  const renderState={time:-1,get qpos(){return view.qpos},xpos:viewP,xmat:viewR};
  function positions(state,p,r){
    p.set(state.geom_xpos);r.set(state.geom_xmat);
    const x=state.xpos,y=state.xmat;
    bids.forEach((id,j)=>{
      p.set(x.subarray(id*3,id*3+3),3*(m.ngeom+j));
      r.set(y.subarray(id*9,id*9+9),9*(m.ngeom+j));
    });
  }
  const renderer={renderState,mj_fwdPosition(){
    mj.mj_fwdPosition(m,view);positions(view,viewP,viewR);
  }};
  function pairs(details){
    const vec=d.contact;
    try{
      const n=vec.size(),out=new Float64Array(n*(details?10:2));
      let k=0;
      for(let i=0;i<n;i++){
        const a=vec.get(i);
        try{
          out[k++]=a.geom1;out[k++]=a.geom2;
          if(details){
            out[k++]=a.efc_address;out[k++]=a.dist;
            const p=a.pos,f=a.frame;
            for(let j=0;j<3;j++)out[k++]=p[j];
            for(let j=0;j<3;j++)out[k++]=f[j];
          }
        }finally{a.delete()}
      }
      return out;
    }finally{vec.delete()}
  }
  function warning(){
    const vec=d.warning;
    for(let i=0;i<vec.size();i++){
      const w=vec.get(i);
      try{if(w.number)return true}finally{w.delete()}
    }
    return false;
  }
  return {mj,m,d,views,meta,bids,pairs,warning,positions,renderer,
    visual:{shapes,meshes:geometry.meshes},
    dispose(){view.delete();d.delete();m.delete()}};
}
