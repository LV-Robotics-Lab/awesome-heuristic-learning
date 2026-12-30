import init from '../agendex/mujoco401/mujoco.js';
import {exact,fixed,pinned} from '../jepa2265/simulation.js';

export const revision='1d80b1c23427e8443a91773499082eaf0ce0288f';
const repo='cheng-haha/DemoParty';
export const source='https://github.com/'+repo+'/blob/'+revision+'/';
export const groups={
  jepa:[['J'],['E'],['P'],['A']],cube:[['cube']],
  marker:[['marker'],['cup','pen_red','pen_black']],airpods:[['bud'],['case']]
};
export const drive=[0,1,2,3,4,5,6,6,7,8,9,10,11,12,13,13];
export const read=[0,1,2,3,4,5,6,8,9,10,11,12,13,14];
const home=[0,.05,.025,-.1,0,0,.0475];
const fileHash='b30e85b44219bf0c2c80d2f18b63ecb46288b8b970a2fcc69ddc479579d0bc2e';
const url=name=>new URL(name,import.meta.url);

async function unzip(name,info,signal){
  const r=await fetch(url(name),{signal});
  if(!r.ok||!r.body)throw Error('YAM '+name+' HTTP '+r.status);
  const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
  return info?exact(stream,info.size,info.sha):new Response(stream).arrayBuffer();
}

export async function assets(task,signal){
  if(!Object.hasOwn(groups,task))throw Error('Unknown YAM task');
  const files=JSON.parse(await fixed(url('files.json'),fileHash,signal));
  const upstream=path=>pinned({
    repo,rev:revision,path,local:'yam-'+path.split('/').at(-1),...files[path]
  },signal);
  const [mj,mesh,base,scene,policy,judge]=await Promise.all([
    unzip('../agendex/mujoco401/mujoco.bin',null,signal).then(wasmBinary=>init({wasmBinary})),
    unzip('yam.bin',files.mesh,signal),upstream('scenes/yam.xml'),upstream('scenes/'+task+'.xml'),
    upstream('policy.py'),upstream('judge.py')
  ]);
  signal.throwIfAborted();
  if(mj.mj_versionString()!=='4.0.1')throw Error('Expected MuJoCo 4.0.1');
  mj.FS.mkdir('/yam');mj.FS.mkdir('/yam/meshes');
  let offset=0;
  for(const [file,count] of files.mesh.parts){
    mj.FS.writeFile('/yam/meshes/'+file,mesh.subarray(offset,offset+count));offset+=count;
  }
  if(offset!==mesh.length)throw Error('YAM mesh layout');
  mj.FS.writeFile('/yam/yam.xml',base);
  mj.FS.writeFile('/yam/'+task+'.xml',scene);
  return {mj,policy,judge};
}

function visuals(mj,m,bodies){
  const meshes={},shapes=[],normals={};
  for(let i=0;i<m.ngeom;i++){
    const color=Array.from(m.geom_rgba.slice(4*i,4*i+4));
    if(!color[3])continue;
    const type=m.geom_type[i],mesh=m.geom_dataid[i];
    const body=bodies[m.geom_bodyid[i]],size=Array.from(m.geom_size.slice(3*i,3*i+3));
    const name=mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i)||'';
    if(type===7&&!meshes[mesh]){
      const a=3*m.mesh_vertadr[mesh],b=3*m.mesh_faceadr[mesh];
      const v=Float32Array.from(m.mesh_vert.subarray(a,a+3*m.mesh_vertnum[mesh]));
      const f=Uint32Array.from(m.mesh_face.subarray(b,b+3*m.mesh_facenum[mesh]));
      meshes[mesh]={v,f};
      const k=3*m.mesh_normaladr[mesh];
      normals[mesh]=Float32Array.from(m.mesh_normal.subarray(k,k+v.length));
    }
    shapes.push({i,name,type,mesh,body,color,size});
  }
  return {visual:{meshes,shapes},normals};
}

export function simulation(mj,task){
  const m=mj.MjModel.from_xml_path('/yam/'+task+'.xml');
  if(!m||m.nu!==16||m.opt.timestep!==.002)throw Error('YAM model mismatch');
  const d=new mj.MjData(m),view=new mj.MjData(m);
  const names=(kind,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,kind.value,i)||'');
  const bodies=names(mj.mjtObj.mjOBJ_BODY,m.nbody);
  const joints=Object.fromEntries(names(mj.mjtObj.mjOBJ_JOINT,m.njnt).map((n,i)=>[n,m.jnt_qposadr[i]]));
  const origin=m.body_pos.slice(),{visual,normals}=visuals(mj,m,bodies);
  const modelInfo=JSON.stringify({bodies,joints,owners:Array.from(m.geom_bodyid)});
  function reset(offsets){
    m.body_pos.set(origin);mj.mj_resetData(m,d);
    const q=drive.map(i=>home[i%7]);
    d.ctrl.set(q);d.qpos.set(q);
    if(task==='airpods')d.qpos[joints.hinge]=1.87;
    if(offsets)groups[task].forEach((group,i)=>{
      for(const name of group){
        const stat=name==='case';
        const a=stat?3*bodies.indexOf(name):joints[name];
        if(!Number.isInteger(a)||a<0)throw Error('YAM reset body '+name);
        const values=stat?m.body_pos:d.qpos;
        values[a]+=offsets[i][0];values[a+1]+=offsets[i][1];
      }
    });
    mj.mj_forward(m,d);
    for(let i=0;i<50;i++)mj.mj_step(m,d);
  }
  function pairs(){
    const contacts=d.contact;
    try{
      const data=new Int32Array(contacts.size()*2);
      for(let i=0;i<data.length/2;i++){
        const c=contacts.get(i);
        try{data[2*i]=c.geom1;data[2*i+1]=c.geom2}finally{c.delete()}
      }
      return data;
    }finally{contacts.delete()}
  }
  // Spectator updates run a separate forward pass. Its data never returns
  // to the controller, sensor or judge.
  // Translate only the spectator coordinates to the tabletop light rig.
  const center=[.2,-.3064,.7694],positions=new Float32Array(3*m.ngeom);
  const renderState={time:-1,get qpos(){return view.qpos},
    xpos:positions,get xmat(){return view.geom_xmat}};
  const renderer={renderState,mj_fwdPosition(){
    mj.mj_fwdPosition(m,view);
    const pos=view.geom_xpos;
    for(let i=0;i<positions.length;i++)positions[i]=pos[i]-center[i%3];
  }};
  return {mj,model:m,data:d,modelInfo,visual,normals,renderer,pairs,reset,joints,
    dispose(){view.delete();d.delete();m.delete()}};
}
