// Two Python policies, one release, the two original Unitree models.
import {entered,invoke,nested} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,penAxis,sceneBytes} from '../index.js?v=traffic1';
import {plant} from '../inputs.js?v=dex';
import {plan,controller,releases} from './source.js?v=reach22';
import {describe} from './guide.js';

const three=x=>x.toFixed(3),deg=x=>(x*180/Math.PI).toFixed(1)+'°';
const geometric=(a,n)=>a.slice(0,n).map(three).join(' ');
const tau=2*Math.PI;
const target=(poses,j,p)=>.014*((poses.charCodeAt(8*j+p)+26)%226-127);

export function simulation(mj,cfg,program,lookup,t){
  const {model:m,data:d}=mj;
  const [radius,half]=m.geom_size.slice(3*48,3*48+2);
  if(m.nq!==29||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005||
     Math.abs(radius*2000-cfg.mm)>1e-5)throw Error('Dex5-S model mismatch');
  const {guide,lines,source,keys:K}=describe(program,t);
  const advanced=cfg.name==='1000b';
  const friction=m.dof_frictionloss.slice(0,22);
  let sample,e,answer,trace,previous,net,k,step,touch,ground,warning,score,idx,pose,applied;
  const start=()=>answer?Math.floor(answer.indices[0]*6)%48:null;
  const turns=()=>Math.abs(net)/tau;
  const seconds=n=>(.005*n).toFixed(3)+' s';

  function reset(seed=cfg.sample){
    sample=lookup(cfg,Number(seed));
    mj.mj_resetData(m,d);
    m.dof_frictionloss.set(friction);
    d.qpos.fill(0,0,22);
    d.qpos.set(sample.q,22);
    mj.mj_forward(m,d);
    previous=penAxis(d.qpos);
    e=answer=touch=ground=score=idx=pose=applied=null;
    trace={seed:Number(seed),line:null};k=net=step=0;warning=false;
  }
  function stop(key,value){
    const line=K[key],at=source[line];
    trace.line=at||null;
    return {line,value:at?'L'+at+' · '+value:String(value)};
  }
  function entries(name,n){
    for(let i=0;i<n;i++)entered(name);
  }
  function* evaluate(){
    // This executes exactly once for the trial. Values and call counts come
    // from CPython, grouped by expression before applying any commands.
    const result=program.run(e),{counts,fields,features,indices,rows,intro}=result;
    if(advanced){
      trace.point=fields.position.map(x=>x*.25);
      entries('atanh',counts.atanh);
      yield stop('point',geometric(trace.point.map(x=>x*1000),3)+' mm');
      entries('atan2',counts.atan2);
      trace.a=fields.angle;
      yield stop('angle',deg(trace.a));
      trace.w=fields.arrival;
      yield stop('arrival','w = '+three(trace.w)+t(' ticks',' 拍'));
      trace.features=features;
      entries('cos',counts.cos);entries('sin',counts.sin);
      yield stop('features','15 · '+geometric(features,3)+'…');
      trace.deltas=fields.sums;
      entries('sum',counts.sum);
      entries('sum › <genexpr> › ord',counts.coefficient);
      yield stop('sums','b '+three(trace.deltas[22])+' · c '+three(trace.deltas[23]));
    }
    trace.first=indices.slice(0,8).map(x=>Math.floor(x));
    entries('int',indices.length);
    yield stop('index',trace.first.join(' ')+'…');
    entries('ord',counts.pose);entries('max',counts.max);entries('min',counts.min);
    trace.initial=rows[0].slice();
    yield stop('targets',rows.length+' × 22 · '+geometric(rows[0],2)+' rad');
    answer=result;
    yield stop('return',t('Opening ','起手 ')+intro+t(' · loop 48',' · 循环 48'));
  }
  function advance(){
    const {kinetic,span,speed}=plant;
    for(let j=0;j<22;j++){
      const ratio=d.qvel[j]/speed;
      m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-ratio*ratio);
    }
    invoke('mj_step',()=>mj.mj_step(m,d));
    step++;
    warning=!!mj.warning();
  }
  function measure(){
    if(!touch&&mj.contact(48))touch=step;
    if(ground)return;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    const low=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(low))warning=true;
    if(low<=0)ground=step;
    else net+=previous[0]*y-previous[1]*x;
    previous=axis;
  }
  function result(){
    return {passed:!warning&&!ground&&!!touch&&turns()>=10,turns:warning?0:turns(),
      seconds:.005*(ground||step),warning,contact:touch,ground,steps:step};
  }
  function* tick(){
    if(score)return true;
    if(k===0){
      e=invoke('read_release',()=>sample.eye.slice());
      yield stop('release',geometric(e,3)+' · '+geometric(e.slice(3),3));
      yield* nested('play',evaluate());
    }
    if(Math.round(d.time/.02)!==k)throw Error('Incorrect control tick');
    const {intro,rows,indices}=answer;
    idx=k<intro?k:intro+(k-intro)%48;
    const row=rows[idx];
    pose=Math.floor(indices[idx]);
    trace.slot=idx;trace.k=k;
    yield stop('row',t('Tick ','拍 ')+k+' · '+(idx<intro?t('Opening ','起手 ')+idx:t('Loop ','循环 ')+(idx-intro)));
    invoke('ctrl.set',()=>{for(let j=0;j<22;j++)d.ctrl[2*j]=row[j]});
    applied=idx;
    yield stop('write','q₀ '+row[0].toFixed(5)+' rad');
    for(let n=0;n<4;n++){
      invoke('advance',advance);
      yield stop('step',seconds(step)+' · '+(n+1)+' / 4');
      if(warning)break;
      invoke('measure',measure);
      yield stop('measure',ground?t('Ground ','落地 ')+seconds(ground):touch?t('Contact ','接触 ')+seconds(touch):t('In air','空中'));
      if(warning)break;
    }
    k++;
    if(!warning&&step<12000)return false;
    score=invoke('evaluate',result);
    yield stop('judge',score.passed?t('Pass','通过'):t('Fail','未通过'));
    return true;
  }
  function readout(){
    const slot=applied==null?'—':applied<answer.intro?t('Opening ','起手 ')+(applied+1):t('Loop ','循环 ')+(applied-answer.intro+1);
    const loss=warning?t('Warning','异常'):ground?t('Drop ','落地 ')+seconds(ground):
      score?(score.passed?t('Pass','通过'):t('Fail','未通过')):touch?seconds(touch):'—';
    return [[t('Turns','有效圈数'),turns().toFixed(2)],[t('Command','指令'),slot],
      [score||ground?t('Result','判定'):t('First touch','首次接触'),loss]];
  }
  function detail(){
    const row=answer?.rows[applied];
    const base=row?row.map((_,j)=>target(program.poses,j,Math.floor(answer.indices[applied]))):null;
    return {reach:{...trace,step,applied,row,base,appliedPose:row?Math.floor(answer.indices[applied]):null,touch,ground,score,actual:Array.from(d.qpos.subarray(0,22))}};
  }
  reset();
  return {mj,model:m,data:d,camera,raw:program.raw,source:program.source,language:'Python',
    lines,guide,tick,readout,reset,detail,fixPhase(){},startTick:start,
    getObservation:()=>e,poseIndex:()=>pose,dt:.02,checkpoint:()=>!!touch||!!ground,
    destroy(){m.delete()}};
}

export async function load({zh,signal,options,accelerate=true}){
  const cfg=plan(options.grip);
  const [module,bytes,py,lookup]=await Promise.all([
    solver(signal,accelerate),sceneBytes(signal,cfg.wide),controller(signal),releases(signal)]);
  signal.throwIfAborted();
  const program=await py.open(cfg);
  const sim=simulation(world(module,bytes),cfg,program,lookup,(en,cn)=>zh?cn:en),clean=sim.destroy;
  sim.destroy=()=>{clean();py.destroy()};
  return sim;
}
