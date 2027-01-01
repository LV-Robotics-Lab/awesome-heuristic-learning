import {entered,invoke,nested} from '../../calls.js';
import {world,solver} from '../../vendor/mj315/index.js?v=contacts';
import {camera,penAxis} from '../index.js?v=paired1';
import {plant} from '../inputs.js?v=dex';
import {controller,inputs,group,model} from './inputs.js';
import {describe} from './guide.js';

const seconds=n=>(n*.005).toFixed(3)+' s';
const fmt=v=>Number.isInteger(v)?String(v):v.toFixed(5);

export function simulation(mj,cfg,program,lookup,lengths,t){
  const {model:m,data:d}=mj;
  const [radius,half]=m.geom_size.slice(144,146);
  if(m.nu!==44||m.nbody!==25||m.nq!==29||m.ngeom!==49||m.opt.timestep!==.005||
     Math.abs(radius*2000-(cfg.wide?17.6:16))>1e-6)throw Error('Incorrect hand model');
  const {lines,keys,at,locations,guide}=describe(program.raw,cfg,lengths,t);
  const staticLoss=m.dof_frictionloss.slice(0,22);
  let release,eye,answer,info,stage,initial,phase,written,previous,net,steps,warning,touch,ground,score;
  const count=()=>Math.abs(net)/(Math.PI*2);
  function reset(seed=845230){
    release=lookup(Number(seed));
    mj.mj_resetData(m,d);
    m.dof_frictionloss.set(staticLoss);
    d.qpos.fill(0,0,22);d.qpos.set(release.q,22);
    mj.mj_forward(m,d);
    eye=answer=info=initial=phase=written=touch=ground=score=null;
    previous=penAxis(d.qpos);net=steps=0;warning=false;
    stage={seed:Number(seed),line:null,fields:{}};
  }
  function stop(name,value){
    const line=keys[name];
    if(line==null)throw Error('Missing trace row '+name);
    stage.line=at[line]||null;
    return {line,value:stage.line?'L'+stage.line+' · '+value:value};
  }
  function setup(){
    const summary=invoke('compile · exec',program.init);
    if(summary.packed!==guide.packed)throw Error('Wrong pose literal');
    return summary;
  }
  function* loadProgram(){
    info=setup();
    if(info.builds){
      const detail=info.unpacked+' → 64 × 8 × 22';
      for(let j=0;j<info.unpacked;j++)entered('_build › ord');
      yield stop('init',detail);
      if(cfg.mode==='a'){
        const n=invoke('dict.clear',program.clear);
        if(n!==info.phaseCount)throw Error('Fine offset count mismatch');
        info.phaseCount=0;
        yield stop('remove',n+' → 0');
      }
    }
  }
  function* choose(){
    // CPython emits the ordered line visits, builtin calls and return value
    // of one play() invocation. These stops inspect that invocation. No
    // controller code is re-run between stops or during the motion.
    const result=program.play(eye),v=result.values,rows=result.chosen.length;
    const render={
      coarse:()=>String(v.coarse),poses:()=>'['+v.sub+'] · 8 × 22',
      fine:()=>info.phaseCount?info.phaseCount+t(' keys',' 个键'):t('Empty · skip','空表 · 跳过'),
      offset:()=>v.off+' · '+(v.fineHit?t('Matched','命中'):t('Keep coarse','沿用粗偏移')),
      _bh:()=>v._bh+' × 20 ms',
      loop:()=>rows+' × 22 · '+(20*result.hold)+' ms / '+t('pose','姿势'),
    };
    render.lambda=render.loop;
    if(!result.lines.length)throw Error('Interpreter missing line entry. Calls: '+JSON.stringify(result.calls));
    for(const n of result.lines){
      const key=locations[n];
      if(!key)throw Error('Unexpected policy line '+n+' in '+cfg.file);
      for(const [op,visits] of Object.entries(result.calls[n]??{})){
        for(let j=0;j<visits;j++)entered(op);
      }
      if(Object.hasOwn(v,key))stage.fields[key]=v[key];
      if(key==='coarse')stage.fields.off=v.coarse;
      if(key==='offset')stage.fields.off=v.off;
      if(key==='lambda'||key==='loop'){
        answer=result;
        initial=answer.chosen[0];
      }
      yield stop(key,render[key]?render[key]():fmt(v[key]));
    }
  }
  function updateFriction(){
    const {kinetic,span,speed}=plant;
    for(let j=0;j<22;j++){
      const ratio=d.qvel[j]/speed;
      m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-ratio*ratio);
    }
    return m.dof_frictionloss[0];
  }
  function advance(){
    mj.mj_step(m,d);steps++;warning=!!mj.warning();
  }
  function measure(){
    if(touch==null&&mj.contact(48))touch=steps;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    const bottom=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(bottom))warning=true;
    else if(bottom<=0)ground=steps;
    else net+=previous[0]*y-previous[1]*x;
    previous=axis;
  }
  function evaluate(){
    return {passed:!!touch&&!ground&&!warning&&steps===12000&&count()>=10,
      warning,turns:warning?0:count(),steps,touch,ground};
  }
  function* tick(){
    if(score)return true;
    if(!steps){
      yield* nested('module',loadProgram());
      eye=invoke('drop',()=>release.eye.slice());
      yield stop('release',eye.map(v=>v.toFixed(3)).join(' '));
      yield* nested('play',choose());
    }
    const k=steps/4;
    if(Math.round(d.time/.02)!==k)throw Error('Invalid finger control rate');
    const i=k%answer.chosen.length;
    phase=answer.chosen[i];stage.i=i;
    yield stop('slot',i+' / '+answer.chosen.length+' · '+t('pose ','姿势 ')+phase);
    const row=answer.targets[phase];
    invoke('ctrl.set',()=>{for(let j=0;j<22;j++)d.ctrl[2*j]=row[j]});
    written=phase;
    yield stop('write','q₀ = '+row[0].toFixed(5)+' rad');
    for(let n=1;n<=4;n++){
      const loss=invoke('update_friction',updateFriction);
      yield stop('loss','loss[0] = '+loss.toFixed(6));
      invoke('mj_step',advance);
      yield stop('step',seconds(steps)+' · '+n+' / 4');
      if(warning)break;
      invoke('record_contact_and_turns',measure);
      yield stop('measure',ground?t('Floor ','触地 ')+seconds(ground):
        touch?t('Touch ','接触 ')+seconds(touch)+' · '+count().toFixed(3):t('In air','空中'));
      if(ground||warning)break;
    }
    if(!ground&&!warning&&steps<12000)return false;
    score=invoke('evaluate',evaluate);
    yield stop('judge',score.passed?t('Pass','通过'):t('Fail','未通过'));
    return true;
  }
  function readout(){
    const outcome=ground?t('Floor ','落地 ')+seconds(ground):
      score?(score.passed?t('Pass','通过'):t('Fail','未通过')):touch?seconds(touch):'—';
    return [[t('Turns','净圈数'),count().toFixed(2)],
      [t('Hold','每姿'),answer?answer.hold*20+' ms':'—'],
      [score||ground?t('Result','判定'):t('Contact','接触'),outcome]];
  }
  function detail(){
    return {finger:{...stage,key:cfg.key,steps,initial,written,touch,ground,score,
      scales:answer?.scales,hold:answer?.hold,targets:answer?.targets,
      actual:Array.from(d.qpos.subarray(0,22))}};
  }
  reset();
  return {mj,model:m,data:d,camera,language:'Python',lines,guide,tick,reset,
    raw:program.raw,source:cfg.source,dt:.02,fixPhase(){},poseIndex:()=>written,
    lineDelay:()=>answer?0:0.09,
    startTick:()=>null,getObservation:()=>eye,checkpoint:()=>!!touch||!!ground,
    detail,readout,decision:()=>answer,result:()=>score,destroy(){m.delete()}};
}

export async function load({zh,signal,options,accelerate=true}){
  const key=options.grip==='fingers'?'05t':options.grip.slice(8);
  const [{plan,lookup},py,mod]=await Promise.all([inputs(signal),controller(signal),solver(signal,accelerate)]);
  try{
    const cfg=group(plan,key);
    const [program,{bin,lengths}]=await Promise.all([py.open(cfg),model(cfg,signal)]);
    signal.throwIfAborted();
    const task=simulation(world(mod,bin),cfg,program,lookup,lengths,(en,cn)=>zh?cn:en);
    const close=task.destroy;
    task.destroy=()=>{close();py.destroy()};
    return task;
  }catch(e){py.destroy();throw e}
}
