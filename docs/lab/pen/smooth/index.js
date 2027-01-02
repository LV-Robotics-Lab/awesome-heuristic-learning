import {nested,invoke,entered} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,penAxis,sceneBytes} from '../index.js';
import {plant} from '../inputs.js';
import {release,patch,controller} from './source.js';
import {parse,source} from './config.js';
import {describe} from './guide.js';

const fmt=n=>n.toFixed(3);
const preview=a=>a.slice(0,3).map(fmt).join(' ')+'…';
export function simulation(mj,cfg,sample,program,t){
  const {model:m,data:d}=mj,{seed,mode}=cfg,{lines,keys,guide}=describe(mode,t,sample.pokes.length);
  const {kinetic,span,friction,bias,noise,pokes}=sample,hybrid=mode==='hybrid',base=mode==='base';
  if(m.nq!==29||m.ngeom!==49||m.nbody!==25||m.nu!==44||m.opt.timestep!==.005)throw Error('Unexpected hand');
  const [radius,half]=m.geom_size.subarray(144,146);
  // Leo scales the hand geoms, leaving the floor and pen friction untouched.
  for(let i=3;i<144;i++)m.geom_friction[i]*=friction;
  let r,axis,sum,k,rows,meta;
  function reset(requested=seed){
    if(Number(requested)!==seed)throw Error('Changing drops requires a new hand model');
    m.dof_frictionloss.set(sample.static);
    mj.mj_resetData(m,d);
    d.qpos.fill(0,0,22);d.qpos.set(sample.q,22);mj.mj_forward(m,d);
    axis=penAxis(d.qpos);sum=0;k=0;rows=meta=null;
    r={seed,friction,mass:sample.mass,joint:sample.joint,step:0,turns:0,first:null,drop:null,
      passed:null,warning:false,spin:false,next:pokes[0]?.start_tick,at:0};
  }
  function observe(){
    const at=k*12;
    const dot=(a,i,b,o=0,s=1)=>a[i]*b[o]+a[i+1]*b[o+s]+a[i+2]*b[o+2*s];
    const local=a=>[0,1,2].map(i=>dot(a,0,d.xmat,9+i,3));
    const xyz=local([0,1,2].map(i=>d.qpos[i+22]-d.xpos[3+i])),v=local(axis);
    return [...xyz.map((x,i)=>.25*Math.tanh(4*(x+bias[i]+noise[at+i]))),
      ...[3,6,9].map(i=>dot(noise,at+i,v))];
  }
  function* events(records,hold=0){
    for(const [key,line,...a] of records){
      const calls=a.pop();
      for(const name of calls)entered(name);
      r.at=line;
      if(key==='plan'){yield {line:keys.plan,value:a[0]+' × 22',hold:.2};continue}
      if(key==='gate'){r.height=a[0];r.spin=a[1]}
      if(key==='weight')r.mix=a;
      if(key==='init')r.phase=a[0];
      if(key==='advance')r.phase=a[0];
      yield {line:keys[key],value:a.map(x=>typeof x==='number'&&!Number.isInteger(x)?fmt(x):String(x)).join(' · '),hold};
    }
  }
  function* start(){
    const [records,output,index]=invoke(hybrid?'reset':'play',()=>program.start(sample.eye));
    yield* events(records,.16);
    if(!hybrid){
      rows=output;meta=index;
      r.intro=rows.length-(base?48:72);
    }
  }
  function* act(){
    const e=invoke('make_camera_reading',observe);
    r.at=0;
    yield {line:keys.read,value:preview(e)};
    const [records,target]=invoke('act',()=>program.act(k,e));
    yield* events(records);
    return target;
  }
  function push(){
    const poke=pokes.find(p=>p.start_tick<=k&&k<p.end_tick);
    r.next=pokes.find(p=>p.start_tick>k)?.start_tick;
    d.xfrc_applied.fill(0,144,150);
    if(poke)d.xfrc_applied.set(poke.force,144);
    r.force=poke?.magnitude_n??0;
  }
  function advance(){
    for(let j=0;j<22;j++)m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-((d.qvel[j]/plant.speed)**2));
    invoke('mj_step',()=>mj.mj_step(m,d));
    r.step++;
    if(mj.warning()||!Number.isFinite(d.qpos[24])){r.warning=true;return}
    if(r.first==null&&mj.contact(48))r.first=r.step*.005;
    const next=penAxis(d.qpos),z=next[2];
    if(r.drop==null){
      if(d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z)<=0)r.drop=r.step*.005;
      else sum+=axis[0]*next[1]-axis[1]*next[0];
    }
    axis=next;r.turns=Math.abs(sum)/(2*Math.PI);
  }
  function status(){
    if(r.warning)return t('Warning','异常');
    if(r.drop!=null)return t('Dropped','落地');
    if(r.passed!=null)return r.passed?t('Pass','通过'):t('Fail','未通过');
    if(base)return t('Loop','循环');
    if(r.mix?.[3]>0&&r.mix[3]<1)return t('Blend','过渡');
    return r.spin?t('Spin','旋转'):t('Catch','接笔');
  }
  function* tick(){
    if(!k){
      r.eye=invoke('release',()=>sample.eye.slice());
      yield {line:keys.eye,value:preview(r.eye),hold:.2};
      yield* nested('initialize',start());
    }
    let target;
    if(hybrid)target=yield* nested('control',act());
    else{
      const index=invoke('row_index',()=>k<r.intro?k:r.intro+(k-r.intro)%(rows.length-r.intro));
      r.mix=meta[index];r.spin=k>=r.intro;r.index=index;r.at=0;target=rows[index];
      yield {line:keys.row,value:'R['+index+'] · '+preview(target)};
    }
    r.target=target;r.at=0;
    for(let j=0;j<22;j++)d.ctrl[j*2]=target[j];
    yield {line:keys.write,value:preview(target)+' rad'};
    if(pokes.length){
      invoke('poke_force',push);
      yield {line:keys.force,value:fmt(r.force)+' N',hold:r.force ? .025 : 0};
    }
    for(let j=0;j<4&&!r.warning;j++){
      invoke('advance',advance);
      yield {line:keys.step,value:r.step+' / 12000 · '+fmt(d.time)+' s',hold:.005};
    }
    k++;r.k=k;
    const done=r.drop!=null||r.warning||k===3000;
    if(done)r.passed=invoke('score',()=>!r.warning&&r.first!=null&&r.drop==null&&r.turns>=10);
    yield {line:keys.measure,value:fmt(r.turns)+' · '+status()};
    return done;
  }
  reset();
  const checkpoint=()=>r.passed!=null||(pokes.length?!!r.force:base?k>=48:r.spin);
  const readout=()=>[[t('Friction','摩擦'),fmt(friction)+'×'],[t('Turns','圈数'),r.turns.toFixed(2)],[t('State','状态'),status()]];
  return {mj,model:m,data:d,camera,dt:.02,paceByEvent:true,tick,reset,readout,lines,guide,
    language:'Python',source:source[mode],raw:program.raw,fixPhase(){},checkpoint,
    detail:()=>({smooth:{...r,actual:Array.from(d.qpos.subarray(0,22))}}),
    destroy(){program.destroy();m.delete()}};
}
export async function load({zh,seed,signal=new AbortController().signal,options,accelerate=true}){
  const cfg=parse(options.grip,seed);
  const [engine,bytes,sample,program]=await Promise.all([solver(signal,accelerate),sceneBytes(signal,false),
    release(cfg,signal),controller(cfg,signal)]);
  await patch(bytes,sample);
  signal.throwIfAborted();
  return simulation(world(engine,bytes),cfg,sample,program,(en,cn)=>zh?cn:en);
}
