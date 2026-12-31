// Live MuJoCo worlds. Files hold a single model plus independent initial
// conditions and PCG64 states for each of the 5,000 public test starts.
import {verified} from '../upstream.js';
import {hashes} from './starts.js';
import {digest} from './sensor.js';

import {tasks} from './settings.js';
export const download=signal=>async name=>{
  const r=await fetch(new URL(name,import.meta.url),{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return r.arrayBuffer();
};
async function inflate(read,key,sha){
  const stream=new Blob([await read(key+'.bin')]).stream().pipeThrough(new DecompressionStream('gzip'));
  return verified(await new Response(stream).arrayBuffer(),sha);
}
export async function layouts(read,task,starts){
  const group=tasks.indexOf(task);
  if(group<0)throw Error('Unknown test');
  const bytes=await inflate(read,task,hashes[task]);
  let v=new DataView(bytes),size=v.getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)));
  const model=new Uint8Array(bytes,size+4,info.model);
  let offset=size+4+info.model;
  if(info.task!==task||offset+5000*info.stride!==bytes.byteLength)throw Error('Unexpected layout count');
  if(starts){
    // A second seed set can use the same geometry and reset record format.
    const {records,root}=await starts(task);
    if(records.byteLength!==5000*info.stride)throw Error('Unexpected reset record size');
    v=new DataView(records);offset=0;info.root=String(root);
  }
  return index=>{
    if(!Number.isInteger(index)||index<0||index>=5000)throw Error('Unknown layout');
    const seed=(BigInt(info.root)<<36n)|BigInt((index<<4)|(group<<1)|1);
    let p=offset+info.stride*index;
    function bigint(){const n=v.getBigUint64(p,true)|(v.getBigUint64(p+8,true)<<64n);p+=16;return n}
    function doubles(n){return Array.from({length:n},()=>{const x=v.getFloat64(p,true);p+=8;return x})}
    const sensor=[bigint(),bigint()],goal=doubles(3),[scale,grip,lid]=doubles(3);
    const poses=Array.from({length:info.n},()=>doubles(4));
    const pushes=task==='push'?[doubles(3),doubles(3)]:[];
    return {task,seed:String(seed),info,model,sensor,goal,scale,grip,lid,poses,pushes};
  };
}

// NumPy's default generator draws consecutive 32-bit camera seeds, taking
// the low word first. Sensor state stops at the image boundary.
export function cameraNoise([state,increment]){
  let high=null;
  return ()=>{
    if(high!==null){const x=high;high=null;return x}
    state=BigInt.asUintN(128,state*47026247687942121848144207491837523525n+increment);
    const shift=state>>122n,word=BigInt.asUintN(64,state^(state>>64n));
    const raw=BigInt.asUintN(64,(word>>shift)|(word<<(64n-shift)));
    high=Number(raw>>32n);
    return Number(raw&0xffffffffn);
  };
}
export async function cameraModule(read){
  return new WebAssembly.Module(await inflate(read,'rays',digest));
}
export function lens(module){
  const e=new WebAssembly.Instance(module,{}).exports;
  e._initialize();
  const mem=e.memory.buffer;
  return {
    rows:new Float32Array(mem,e.rows(),96*21),camera:new Float32Array(mem,e.eye(),13),
    snap(n,top,seed=0){
      if(n>96)throw Error('Camera capacity exceeded');
      if(top)e.top(n,seed);else e.hand(n);
      return new Uint8Array(mem,e.output(),top?2048*1152*3:192*144*3);
    }
  };
}

function paint(task,body){
  const labels=[];
  function mark(name,x,y,z,w,h,rgb){labels.push({body:body(name),offset:[x,y,z],size:[w,h,.00001],rgb})}
  const pink=[210,50,186];
  if(task==='jepa'||task==='push')mark('target',0,.04,.00002,.148,.002,pink);
  if(task==='buds'||task==='marker'){
    const buds=task==='buds';
    if(buds)mark('target',0,-.013,.02402,.03,.004,pink);
    else mark('target',0,-.016,.05402,.0105,.0045,pink);
    const z=buds?.03002:.08402;
    for(let i=0;i<(buds?2:1);i++){
      mark('p'+i,-.0035,0,z,.0035,.004,i?[29,188,83]:[236,66,38]);
      mark('p'+i,.0035,0,z,.0035,.004,[243,190,36]);
    }
  }
  return labels;
}
function physics(mj,trial){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const path='/myjepa.mjb',fs=new mj.MjVFS();
  let m;
  mj.FS.writeFile(path,trial.model);
  try{m=mj.MjModel.from_binary_path(path,fs)}finally{mj.FS.unlink(path);fs.delete()}
  if(!m||m.nq!==trial.info.nq||m.nu!==16||m.ngeom!==trial.info.ngeom||m.opt.timestep!==.002)
    throw Error('Model header mismatch');
  return m;
}
export function create(mj,trial,module){
  const model=physics(mj,trial),data=new mj.MjData(model),view=new mj.MjData(model);
  const {task,info,scale,goal,poses,grip,lid}=trial;
  const body=name=>info.bodies.indexOf(name),items=poses.map((_,i)=>body('p'+i));
  const tags=paint(task,body),sensor=lens(module);
  const extra=task==='cube'?[body('face')]:[];
  for(const b of [...items,...extra]){
    model.body_mass[b]*=scale;
    for(let j=0;j<3;j++)model.body_inertia[3*b+j]*=scale;
  }
  for(let i=0;i<model.ngeom;i++)if(model.geom_priority[i]===2)model.geom_friction[3*i]=grip;
  const dest=body('target');
  const yaw=a=>[Math.cos(a*.5),0,0,Math.sin(a*.5)];
  model.body_pos.set([goal[0],goal[1],0],dest*3);
  model.body_quat.set(yaw(goal[2]),dest*4);
  mj.mj_setConst(model,data);
  let nextSeed;
  function reset(){
    mj.mj_resetData(model,data);
    data.qpos.set(info.q);data.ctrl.set(info.q);
    poses.forEach(([x,y,z,t],i)=>data.qpos.set([x,y,z,...yaw(t)],16+7*i));
    if(task==='buds')data.qpos[model.nq-1]=lid;
    mj.mj_forward(model,data);
    for(let i=0;i<50;i++)mj.mj_step(model,data);
    nextSeed=cameraNoise(trial.sensor);
  }
  reset();
  const ngeom=model.ngeom,total=ngeom+tags.length,rows=sensor.rows;
  const shapes=Array.from({length:total},(_,i)=>{
    const tag=tags[i-ngeom],b=tag?tag.body:model.geom_bodyid[i],type=tag?6:model.geom_type[i];
    const size=tag?tag.size:Array.from(model.geom_size.subarray(3*i,3*i+3));
    const colors=tag?tag.rgb:task==='cube'&&!i?[144,146,148]:
      Array.from(model.geom_rgba.subarray(i*4,i*4+3),v=>Math.fround(v*255));
    const dims=type===5?[size[0],size[0],size[1]]:type===2?Array(3).fill(size[0]):size;
    const kind={6:0,5:1,2:2}[type];
    if(kind==null||b<0)throw Error('Unexpected geometry');
    rows.set([...dims,...colors,kind,tag?.000005:Math.min(.001,Math.min(...dims)*.18),tag?2:b?23:3],i*21+12);
    // The spectator view uses a brighter casing for contrast. Both camera
    // kernels already have the native paint in their separate rows buffer.
    const name=info.bodies[b],link=/^arm([01])_(\d+)$/.exec(name);
    let finish=colors;
    if(link)finish=type===2?[57,66,73]:Number(link[2])%2?[100,117,130]:[175,191,198];
    if(name==='base0'||name==='base1')finish=[47,62,71];
    return {i,type,name:tag?'stripe':'',body:name,size,color:[...finish.map(v=>v/255),1]};
  });
  function coordinates(d,p,m){
    p.set(d.geom_xpos);m.set(d.geom_xmat);
    const xyz=d.xpos,r=d.xmat;
    tags.forEach(({body:b,offset:[x,y,z]},k)=>{
      const i=ngeom+k;
      m.set(r.subarray(b*9,b*9+9),i*9);
      for(let a=0;a<3;a++){
        const j=9*b+3*a;
        p[3*i+a]=xyz[3*b+a]+(r[j]*x+r[j+1]*y+r[j+2]*z);
      }
    });
  }
  const renderState={time:-1,get qpos(){return view.qpos},
    xpos:new Float64Array(total*3),xmat:new Float64Array(total*9)};
  const renderer={renderState,mj_fwdPosition(){
    mj.mj_fwdPosition(model,view);coordinates(view,renderState.xpos,renderState.xmat);
  }};
  const p=new Float64Array(3*total),m=new Float64Array(9*total);
  function snap(name){
    coordinates(data,p,m);
    for(let i=0;i<total;i++){
      const r=21*i;
      for(let axis=0;axis<3;axis++){
        rows[r+axis]=p[3*i+axis];
        for(let d=0;d<3;d++)rows[r+3+3*axis+d]=m[9*i+3*d+axis];
      }
    }
    const top=name==='top';
    if(!top){
      const k=info.wrists[Number(name.at(-1))],cam=sensor.camera;
      const xyz=data.cam_xpos,mat=data.cam_xmat;
      for(let axis=0;axis<3;axis++){
        cam[axis]=xyz[3*k+axis];
        for(let d=0;d<3;d++)cam[3+3*axis+d]=(axis===2?-1:1)*mat[9*k+3*d+axis];
      }
      cam[12]=Math.tan(model.cam_fovy[k]*Math.PI/360);
    }
    return sensor.snap(total,top,top?nextSeed():0);
  }
  const ids=Array.from(model.geom_bodyid);
  function contacts(){
    const list=data.contact,pairs=[];
    try{
      for(let i=0,n=list.size();i<n;i++){
        const c=list.get(i);
        try{const v=c.geom;pairs.push([ids[v[0]],ids[v[1]],v[0],v[1]])}finally{c.delete()}
      }
    }finally{list.delete()}
    return pairs;
  }
  function warnings(){
    const list=data.warning;
    for(let i=0;i<list.size();i++){
      const item=list.get(i);try{if(item.number>0)return true}finally{item.delete()}
    }
    return false;
  }
  const dispose=()=>{data.delete();view.delete();model.delete()};
  return {mj,trial,task,body,items,model,data,renderer,visual:{shapes,meshes:{}},reset,snap,contacts,warnings,dispose};
}
