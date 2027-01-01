import init from '../vendor/mj316/init.js';
import {verified} from '../upstream.js';
import {local,library,moduleFrom} from './load.js';
import {tape} from './tape.js';

export const versions=['pace24','pace17'];
export const lanes=['stairs','stones','gaps','blocks','ramp','plates','obstacles','waves'];
export const modes=['calm','push','noise','stress'];
export const seeds=[5,0,17,24];
export const built17='3cc0fec60bf6523627d377cf7020c0f191a406a7051b38fab2fbc0c5a4a81e04';
const box='pace17-'+built17.slice(0,16);
const key=local('./built/'+built17).href;
const down=Float64Array.of(0,0,-1),ground=Uint8Array.of(0,0,1,0,0,0);
const clip=(x,min,max)=>Math.max(min,Math.min(max,x));
const finite=arr=>arr.every(Number.isFinite);
const rounded=x=>Math.round(1000*x)/1000;

async function cached() {
  try {
    const hit=await (await caches.open(box)).match(key);
    if(hit)return await verified(new Uint8Array(await hit.arrayBuffer()),built17);
  }catch{}
}

async function original17(mj,xml,notify){
  const hit=await cached();
  if(hit)return hit;
  // Same six arrays as web/model.py. Only robot constants enter the compiler worker.
  const model=mj.MjModel.from_xml_string(xml);
  const fields=['body_pos','body_quat','body_subtreemass','jnt_axis','jnt_range','actuator_ctrlrange'];
  const constants=fields.map(k=>'double '+k+'['+model[k].length+']={'+Array.from(model[k]).join(',')+'};\n').join('');
  model.delete();
  const builder=new Worker(local('compile.js'),{type:'module'});
  try{
    const binary=await new Promise((resolve,reject)=>{
      builder.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        else if(data.binary)resolve(data.binary);
        else notify(data);
      };
      builder.onerror=e=>reject(Error(e.message||'Pace17 compiler failed'));
      builder.postMessage({constants});
    });
    await verified(binary,built17);
    try{await (await caches.open(box)).put(key,new Response(binary))}catch{}
    return binary;
  }finally{builder.terminate()}
}

// Record the actual MuJoCo requests of the author's web bridge, in order.
// This second robot is the controller's internal estimate. It never sees the true course.
function inspector(mj) {
  let active=null;
  const methods=Object.fromEntries(Object.entries(mj).filter(([k,v])=>/^mju?_/.test(k)&&typeof v==='function')
    .map(([k,fn])=>[k,(...args)=>{
      const out=fn(...args);
      if(active)active.push(k);
      return out;
    }]));
  return {mj:Object.assign(Object.create(mj),methods),begin(on){active=on?[]:null},end(){const a=active;active=null;return a}};
}

export async function prepare(notify=()=>{}) {
  const lib=await library();
  const [wasmBinary,maps,bridge,streams]=await Promise.all([
    lib.mujoco(),lib.model(),lib.source('web/bridge.mjs'),fetch(local('streams.json')).then(r=>r.json())
  ]);
  const mj=await init({wasmBinary});
  if(mj.mj_version()!==3016000)throw Error('Expected MuJoCo 3.16.0');
  const api=await moduleFrom(bridge),tap=inspector(mj);
  const m=mj.MjModel.from_xml_string(maps.course),d=new mj.MjData(m);
  if(m.opt.timestep!==.002||m.nq!==36||m.nv!==35||m.nu!==29||
     !Array.from({length:29},(_,i)=>m.actuator_trnid[2*i]===i+1).every(Boolean))throw Error('Course dimensions changed');
  const torso=m.body('torso_link').id,vel=new mj.DoubleBuffer(6),idbuf=new mj.IntBuffer(1),show=new mj.MjData(m);
  const controllers=new Map();
  const walk=async name=>{
    if(!versions.includes(name))throw Error('Unknown controller');
    if(!controllers.has(name)){
      const bytes=name==='pace24'?await lib.official():await original17(mj,maps.robot,notify);
      controllers.set(name,await api.controller(tap.mj,maps.robot,bytes));
    }
    return controllers.get(name);
  };
  mj.mj_resetDataKeyframe(m,d,0);mj.mj_forward(m,d);
  return {lib,mj,m,d,tap,walk,streams,regions:maps.regions,torso,vel,idbuf,show};
}

export async function trial(env,input,{frames=true}={}) {
  const {mj,m,d,tap,regions,streams,torso,vel,idbuf,show}=env;
  const {controller,seed,mode,lane}=input;
  if(!seeds.includes(seed)||!modes.includes(mode)||!lanes.includes(lane))throw Error('Unknown course option');
  const policy=await env.walk(controller);
  const laneInfo=regions[lanes.indexOf(lane)],a=laneInfo.heading*(Math.PI/180);
  const c=Math.cos(a),s=Math.sin(a),speed=1,periods=Math.ceil(50*(1.5*laneInfo.u1/speed+1));
  const tapeIn=tape(streams,input),[fwd,left,offset]=tapeIn.start;
  mj.mj_resetDataKeyframe(m,d,0);
  d.qpos.set([c*fwd-s*left,s*fwd+c*left],0);
  d.qpos.set([Math.cos((a+offset)/2),0,0,Math.sin((a+offset)/2)],3);
  mj.mj_forward(m,d);
  policy.reset();
  const p=new Float64Array(3),cmd=new Float64Array(3),seen=new Int32Array(693),h=new Float64Array(693);
  const hits=frames?new Float64Array(693*3):null,dxy=tapeIn.drift;
  let n=0,events;
  function visit(line,t=-1){if(frames)events.push([line,t])}
  function location(){
    const [x,y]=d.qpos,along=c*x+s*y,side=-s*x+c*y;
    const why=d.xmat[17]<Math.cos(1.4)?'fell':
      along>=laneInfo.u0&&Math.abs(side)>laneInfo.half_w?'left lane':
      along>=laneInfo.u1?'crossed line':n===periods?'timeout':'';
    return {along,side,distance:along-fwd,reason:why};
  }
  let here=location();
  function observation(yaw) {
    if(n) {
      const err=a-yaw,target=clip(1.2*Math.atan2(Math.sin(err),Math.cos(err)),-.6,.6);
      cmd[0]=Math.min(speed,cmd[0]+.04);
      cmd[2]=clip(target,cmd[2]-.04,cmd[2]+.04);
    }
    if(n)visit(128);
    const row=new Float64Array(70),sense=d.sensordata;
    mj.mj_objectVelocity(m,d,mj.mjtObj.mjOBJ_BODY.value,torso,vel,0);
    const v=vel.GetView(),rot=d.xmat;
    for(let i=0;i<3;i++){
      const t=9*torso+i;
      row[i]=rot[t]*v[3]+rot[t+3]*v[4]+rot[t+6]*v[5];
      row[3+i]=sense[91+i];
    }
    const w=sense[87],x=sense[88],y=sense[89],z=sense[90];
    row[6]=-2*(x*z-w*y);row[7]=-2*(y*z+w*x);row[8]=2*(x*x+y*y)-1;
    row.set(cmd,9);row.set(sense.subarray(0,58),12);
    const err=tapeIn.sensor();
    if(err)for(let i=0;i<67;i++)row[i<9?i:i+3]+=err[i];
    return row;
  }
  function patches(yaw,centres) {
    const noise=tapeIn.scan(),map=new Uint16Array(98),packed=new Float64Array(294);
    const points=frames?new Float32Array(294):null;
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const body=d.xpos,bx=body[3*torso],by=body[3*torso+1],bz=body[3*torso+2];
    p[2]=bz+5;
    let count=0,lo=Infinity,hi=-Infinity;
    for(let b=0;b<2;b++)for(let i=0;i<49;i++){
      const j=clip(Math.floor((centres[2*b]+(Math.floor(i/7)-3)*.05+.8)/.05+.5),0,32);
      const l=clip(Math.floor((centres[2*b+1]+(i%7-3)*.05+.5)/.05+.5),0,20);
      const k=j+33*l;
      map[49*b+i]=k;
      seen[k]=n+1;
      packed[b*147+i]=j*.05-.8;
      packed[b*147+49+i]=l*.05-.5;
    }
    visit(67);
    // One ray per unique cell, in NumPy's sorted order. Both patches share its observation.
    for(let k=0;k<693;k++)if(seen[k]===n+1){
      count++;
      const x=-.8+.05*(k%33)+dxy[0],y=-.5+.05*Math.floor(k/33)+dxy[1];
      p[0]=bx+cos*x-sin*y;p[1]=by+sin*x+cos*y;
      const dist=mj.mj_ray(m,d,p,down,ground,true,-1,idbuf,null);
      const z=dist<0?bz-.76:p[2]-dist;
      h[k]=clip(bz-.5-z+dxy[2]+(noise?noise[k]:0),-1,1);
      lo=Math.min(lo,h[k]);hi=Math.max(hi,h[k]);
      if(frames){hits[3*k]=p[0];hits[3*k+1]=p[1];hits[3*k+2]=z}
    }
    visit(81);
    for(let i=0;i<98;i++){
      const k=map[i];
      packed[(i<49?98:196)+i]=h[k];
      if(frames)points.set(hits.subarray(3*k,3*k+3),3*i);
    }
    return {packed,count,points,lo,hi};
  }
  function pose(poses,at) {
    // Only the display copy runs kinematics at post-step qpos. Never recompute sensors on the scored robot.
    show.qpos.set(d.qpos);mj.mj_kinematics(m,show);
    poses.set(show.xpos,at*217);poses.set(show.xquat,at*217+93);
  }
  const out=()=>({controller,lane,mode,seed,result:here.reason,seconds:rounded(d.time),distance:rounded(here.distance),updates:n});
  function step() {
    if(here.reason)return null;
    if(frames)events=[];
    const before=here,qpos=d.qpos.slice(),qvel=d.qvel.slice(),clock=d.time;
    const body=d.xquat,yaw=2*Math.atan2(body[4*torso+3],body[4*torso]);
    const obs=observation(yaw);visit(129);
    tap.begin(frames);
    const centres=policy.look(obs),look=tap.end();visit(130);
    const {packed,count,points,lo,hi}=patches(yaw,centres);visit(131);
    tap.begin(frames);
    const order=policy.act(packed),act=tap.end(),log=policy.log(),down=policy.execution()[0];
    visit(132);visit(133);
    const ticks=n?10:9,poses=frames?new Float32Array((ticks+1)*217):null;
    const motor=frames?new Float64Array(ticks*87):null;
    if(frames)pose(poses,0);
    let push=null,ctrl=null;
    for(let t=0;t<ticks;t++) {
      if(n&&n%200===0&&t===1){
        push=tapeIn.push();
        if(push){for(let j=0;j<6;j++)d.qvel[j]+=push[j];visit(140,t)}
      }
      const sense=d.sensordata,cmd=d.ctrl;
      for(let j=0;j<29;j++)cmd[j]=order[29+j]*(order[j]-sense[j])-order[58+j]*sense[29+j]+order[87+j];
      visit(141,t);
      if(t===0)ctrl=cmd.slice();
      if(frames){motor.set(sense.subarray(0,58),87*t);motor.set(cmd,87*t+58)}
      mj.mj_step(m,d);visit(142,t);
      if(frames)pose(poses,t+1);
    }
    if(!finite(d.qpos)||!finite(order)||!finite(log))throw Error('Non-finite simulation');
    n++;
    here=location();
    // Read the original runner's terminal warning counters, including any warning corrected by a later step.
    if(here.reason){
      const ws=d.warning;
      try{
        for(let k=0;k<ws.size();k++){
          const w=ws.get(k),total=w.number;
          w.delete();
          if(total)throw Error('MuJoCo warning '+k+' ('+total+')');
        }
      }finally{ws.delete()}
    }
    if(here.reason)visit({'fell':117,'left lane':120,'crossed line':123,'timeout':126}[here.reason]);
    return {n:n-1,events,qpos,qvel,obs,centres,packed,count,points,lo,hi,order,log,look,act,down,ticks,poses,motor,push,
      clock,ctrl,end:d.time,before,after:here,finished:here.reason?out():null};
  }
  return {step,result:out,periods,laneInfo,offset:tapeIn.start,drift:dxy};
}
