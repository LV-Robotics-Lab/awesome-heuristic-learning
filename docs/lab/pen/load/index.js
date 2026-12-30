import {invoke} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {verified} from '../../upstream.js';
import {plant,targetCodes} from '../inputs.js?v=dex';
import {camera,observe,penAxis,prelude,sceneBytes} from '../index.js?v=secondpass';
import {models,releases,noiseSha,selector} from './inputs.js';
import {describe} from './guide.js';

const root='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/pen_load/';
const packed=String.fromCodePoint(...targetCodes);
const weights=Array.from(packed,c=>(c.charCodeAt(0)+26)%226-127);
const first=23660000;
const dt=.02;
const positive=x=>((x%48)+48)%48;
const fmt=n=>(n*1000).toFixed(4)+' mrad';

async function hand(mass,signal,accelerate){
  const [bytes,module]=await Promise.all([sceneBytes(signal,false),solver(signal,accelerate)]);
  const {patch,sha}=models[mass];
  for(const [offset,s] of patch)bytes.set(Uint8Array.from(atob(s),c=>c.charCodeAt(0)),offset);
  await verified(bytes.buffer,sha);
  return world(module,bytes);
}

async function localNoise(signal){
  const res=await fetch(new URL('./noise.bin',import.meta.url),{signal});
  if(!res.ok)throw Error('No local sensor noise');
  const data=await res.arrayBuffer();
  await verified(data,noiseSha);
  return new DataView(data);
}

function resetHand(mj,q){
  const {model,data}=mj;
  mj.mj_resetData(model,data);
  for(let j=0;j<22;j++)model.dof_frictionloss[j]=plant.kinetic[j]+plant.span[j];
  data.qpos.fill(0,0,22);
  data.qpos.set(q,22);
  mj.mj_forward(model,data);
}
function integrate(mj){
  const {model,data}=mj;
  const {kinetic,span,speed}=plant;
  for(let j=0;j<22;j++)model.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-((data.qvel[j]/speed)**2));
  invoke('mj_step',()=>mj.mj_step(model,data));
}
function buildCycle(a){
  return Array.from({length:48},(_,i)=>{
    const p=Math.floor(positive(a+i)/6);
    return Float64Array.from({length:22},(_,j)=>.014*weights[j*8+p]);
  });
}
function residual(samples){
  const sorted=samples.slice(22*10).sort();
  if(sorted.length!==836)throw Error('Expected 38 × 22 joint measurements');
  return (sorted[417]+sorted[418])*.5;
}

export async function load({zh,signal,options={},accelerate=true}){
  const t=(a,b)=>zh?b:a;
  const {mass=17.5,mode='record',seed=first+3}=options;
  const col=[17.5,35,70].indexOf(mass),live=mode==='sensor',auto=live||mode==='record';
  if(col<0||!['sensor','record','slow','smooth'].includes(mode))throw Error('Invalid pen case');
  const [mj,empty,noise]=await Promise.all([hand(mass,signal,accelerate),
    live&&hand(mass,signal,accelerate),live&&localNoise(signal)]);
  const {model,data}=mj;
  const [radius,half]=model.geom_size.slice(48*3,48*3+2);
  if(model.nq!==29||model.nu!==44||model.ngeom!==49||model.opt.timestep!==.005||radius!==.008&&Math.abs(radius-.008)>1e-9)
    throw Error('Unexpected pen model');
  const lines=[...prelude,"packed = '"+packed+"'",
    'cycle = decode_48(packed, a)',
    'k = round(time / 0.02)',
    ...(live?['if k < 48: sample(hand, empty, noise)']:[]),
    'if k == 48:',
    ...(auto?[live?'    median = residual(readings, empty)':'    median = recorded_residual()',
      '    blend = median < 0.00250']:['    blend = '+(mode==='smooth'?'True':'False')]),
    'j = k if k < 48 else (k-48) * 6 // 7',
    'u = cycle[j % 48]',
    'if k >= 48 and blend:',
    '    u = (u + previous) * 0.5',
    'previous = cycle[j % 48]',
    'ctrl[::2] = u',
    'for _ in range(4): step_with_friction()'];
  const guide=describe(t,live,auto);
  const samples=new Float64Array(48*22);
  let row,release,e,cycle,phase,k,current,prev,median,blend,prior,net,touch,ground,step,warning;
  function reset(next=seed){
    row=Number(next)-first;
    release=releases[row];
    if(!release)throw Error('Unknown release');
    resetHand(mj,release.q);
    // The isolated twin runs the same commands. Its free pen starts well clear
    // of the fixed hand and cannot reach it during the observation window.
    if(live)resetHand(empty,[4,0,10,1,0,0,0]);
    e=cycle=phase=current=prev=median=blend=null;
    prior=penAxis(data.qpos);
    k=net=touch=ground=step=0;warning=false;samples.fill(0);
  }
  function sample(){
    for(let j=0;j<22;j++){
      const offset=22*k+j;
      const epsilon=noise.getFloat64((row*48*22+offset)*8,true);
      samples[offset]=Math.abs((data.qpos[j]+epsilon)-empty.data.qpos[j]);
    }
  }
  function advance(){
    integrate(mj);
    step++;
    if(mj.warning()){warning=true;return}
    if(!touch&&mj.contact(48))touch=step;
    if(ground)return;
    const axis=penAxis(data.qpos),[x,y,z]=axis;
    const bottom=data.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(bottom<=0)ground=step;
    else net+=prior[0]*y-prior[1]*x;
    prior=axis;
  }
  const signTurns=()=>net/(2*Math.PI);
  const status=()=>warning?t('Warning','异常'):ground?t('Dropped','落地'):
    step<12000?'':touch&&Math.abs(signTurns())>=10?t('Pass','通过'):t('Fail','未通过');
  const chosen=()=>blend==null?'—':blend?t('Smooth','平滑'):t('Slow','慢速');
  function* tick(){
    if(k===0){
      e=invoke('observe',()=>observe(data,release));
      yield {line:0,value:e.map(v=>v.toFixed(3)).join(' ')};
      const angle=invoke('Math.atan2',()=>Math.atan2(e[4],e[3]));
      const norm=invoke('Math.hypot',()=>Math.hypot(e[3],e[4]));
      const imag=norm**1e-6*invoke('Math.sin',()=>Math.sin(angle*1e-6));
      yield {line:1,value:'Im '+imag.toExponential(4)};
      phase=-15278875*imag-139.94*e[2]+18.299;
      yield {line:2,value:phase.toFixed(4)+' → '+startTick()};
      yield {line:3,value:'22 × 8'};
      cycle=invoke('decode_48',()=>buildCycle(phase));
      yield {line:4,value:'48 × 22'};
    }
    const i=Math.round(data.time/dt);
    if(k!==i)throw Error('Lost one control tick');
    yield {line:5,value:String(i)};
    if(live&&k<48){
      invoke('sample',sample);
      yield {line:6,value:(k+1)+' / 48'};
    }
    const test=live?7:6;
    yield {line:test,value:String(k===48)};
    if(k===48){
      if(auto){
        median=live?invoke('residual',()=>invoke('median',()=>residual(samples)))
                   :invoke('recorded_residual',()=>release.median[col]);
        yield {line:test+1,value:fmt(median),hold:.35};
        blend=median<.00250;
      }else blend=mode==='smooth';
      yield {line:test+(auto?2:1),value:chosen(),hold:.65};
    }
    const n=test+(auto?3:2);
    const j=i<48?i:Math.floor((i-48)*6/7);
    yield {line:n,value:String(j)};
    let u=cycle[j%48];
    current=Math.floor(positive(phase+j%48)/6);
    yield {line:n+1,value:'q₀ '+u[0].toFixed(4)+' rad'};
    yield {line:n+2,value:String(i>=48&&blend)};
    if(i>=48&&blend){
      u=Float64Array.from(u,(x,l)=>(x+prev[l])*.5);
      yield {line:n+3,value:'q₀ '+u[0].toFixed(4)+' rad'};
    }
    prev=cycle[j%48];
    yield {line:n+4,value:'q₀ '+prev[0].toFixed(4)+' rad'};
    for(let l=0;l<22;l++)data.ctrl[2*l]=u[l];
    yield {line:n+5,value:'q₀ '+data.ctrl[0].toFixed(4)+' rad'};
    if(live&&k<48)invoke('empty_hand',()=>{
      empty.data.ctrl.set(data.ctrl);
      for(let sub=0;sub<4;sub++)integrate(empty);
    });
    for(let sub=0;sub<4&&!warning;sub++)invoke('advance',advance);
    k++;
    yield {line:n+6,value:data.time.toFixed(3)+' s',hold:dt};
    return warning||k===3000;
  }
  function startTick(){return phase===null?null:positive(Math.floor(phase))}
  function readout(){
    return [[t('Turns','圈数'),Math.abs(signTurns()).toFixed(2)],
      [t('Motion','动作'),blend===null?Math.min(k,48)+' / 48':chosen()],
      status()?[t('Result','结果'),status()]:[t('Pose','手势'),current==null?'—':(current+1)+' / 8']];
  }
  function detail(){
    return {load:{k,median,blend,ground,touch,net:signTurns(),warning,step,
      passed:step===12000&&!!touch&&!ground&&!warning&&Math.abs(signTurns())>=10}};
  }
  reset();
  return {mj,model,data,camera,raw:selector,source:root+'smooth.py',lines,guide,tick,readout,reset,
    packed,weights,detail,dt,paceByEvent:true,checkpoint:()=>blend!==null,startTick,
    poseIndex:()=>current,getObservation:()=>e,language:'Python'};
}
