import {nested,entered} from '../calls.js';
import {world,anatomy} from './plant.js';
import {guide} from './guide.js';
import {preset} from './preset.js';

const f32=Float32Array.from.bind(Float32Array);
const fmt=(x,n=2)=>Number(x).toFixed(n);
const vector=(v,scale=1)=>v.map(x=>fmt(x*scale,1)).join(' ');
function* runFrame(path,i,fn){
  if(i===path.length){yield fn();return}
  yield* nested(path[i],runFrame(path,i+1,fn));
}

export async function load({options={},zh=false,signal=new AbortController().signal,check=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const {mj,m,d,cfg,code,snapshot,reset:init}=await world(signal,check);
  const study=guide(t),model=anatomy(m,zh);
  const brightest=a=>{
    const i=a.reduce((idx,x,i)=>Math.abs(x)>Math.abs(a[idx])?i:idx,0);
    return model.anatomy.muscles[i]+' '+fmt(a[i],4);
  };
  let mode,seed,policy,n,mark,hit,peak,history,complete,success,strict,fault,terminal,upright;
  let path,nominal,group,blend,metric,last,pulses,consumed;
  const current=()=>d.site_xpos.subarray(3*cfg.tip,3*cfg.tip+3);
  function reset(args){
    ({mode,seed,policy}=preset(args?.mode??options.mode,args?.seed??options.seed,args?.policy??options.policy));
    init(mode,seed,policy);
    n=0;history=[];nominal=[];mark=peak=blend=last=null;
    hit=complete=success=strict=fault=terminal=consumed=false;
    upright=true;pulses=0;group=0;path=[...current()];
    metric=Math.hypot(...code.goal.map((x,i)=>x-current()[i]));
  }
  function update(key,value){
    switch(key){
      case 'B15':return t('Reset · ','初态 · ')+fmt(metric*1000,1)+' mm';
      case 'B22':entered('make_policy');return t('Feedback · 354 channels','反馈 · 354 路');
      case 'P16':case 'W155':return vector(value,1000)+' mm';
      case 'W42':
        blend={size:value[0],seed:value[1],scores:value[2],round:0};
        return value[0]+' → '+value[1].length+' · '+fmt(value[2][0])+' mm';
      case 'W47':blend.pool=value;return value+' × 12 '+t('blends','组混合');
      case 'W70':
        Object.assign(blend,{round:value[0],ids:value[1],ratios:value[2],scores:value[3]});
        return value[0]+'/4 · '+fmt(Math.min(...value[3]))+' mm';
      case 'W81':blend.winner=value[0];return t('Row ','第 ')+(value[0]+1)+t('',' 行')+' · '+fmt(value[1])+' mm';
      case 'W85':nominal=value.flat();return t('36 forecasts from tick 65','从第 65 拍起 36 个预估点');
      case 'W25':pulses=value;return value+'/4 · '+brightest(code.provisional);
      case 'P20':return t('100 commands fixed','锁定 100 拍指令');
      case 'W161':group=+(value>=45)+ +(value>=65)+ +(value>=85);return t('Pulse ','脉冲 ')+(1+group)+'/4';
      case 'W118':return 'Δ '+vector(value[1])+' mm';
      case 'W124':return 'XYZ '+value.map(x=>fmt(x,3)).join(' ');
      case 'W142':return brightest(code.provisional.subarray(0,242));
      case 'F23':return brightest(code.debt);
      case 'F25':return brightest(code.provisional);
      case 'F31':return value+'/5 · '+brightest(code.expected);
      case 'B29':
        group=+(n>=45)+ +(n>=65)+ +(n>=85);
        return t('Pulse ','脉冲 ')+(1+group)+' · '+brightest(code.action);
      case 'W228':
        entered('sigmoid_muscle_activation');d.ctrl.set(code.ctrl);
        return brightest(d.ctrl);
      case 'W229':
        for(let i=0;i<5;i++){entered('mj_step');mj.mj_step(m,d)}
        n++;path.push(...current());
        metric=Math.hypot(...code.goal.map((x,i)=>x-current()[i]));
        hit=null;last=null;
        return fmt(d.time,3)+' s · '+d.ncon+t(' contacts',' 处接触');
      case 'W230':
        entered('mj_kinematics');mj.mj_kinematics(m,d);snapshot();
        return t('Head ','头高 ')+fmt(code.head[2],3)+' m';
      case 'W202':
        upright=value;
        return fmt(code.root[2],3)+' / '+fmt(code.head[2],3)+' m';
      case 'W203':
        [metric,hit]=value;
        return fmt(metric*1000)+(metric<.025?' < ':' ≥ ')+'25 mm';
      case 'B32':return fmt(code.obs[3]*1000)+' mm · Δx';
      case 'B44':
        last=value[1];fault=value[2];terminal=value[3];
        if(n>=86){history.push(value[0]);peak=Math.max(peak??0,last)}
        return n>=86?history.filter(Boolean).length+' / 15':n+' / 100';
      case 'B49':
        complete=!!value.complete;strict=!!value.below20;success=!!value.success;
        terminal=consumed=true;
        return (success?t('Pass','通过'):t('Miss','未过'))+' · '+(complete?fmt(value.peak_point_mm,3)+' mm':t('Incomplete','未跑完'));
      default:throw Error('Missing body trace '+key);
    }
  }
  function* tick(){
    for(;;){
      const msg=code.next();
      if(!msg)throw Error('Missing trial result');
      const [key,stack,gates,data]=msg;
      yield* runFrame(stack,0,()=>{
        const value=update(key,data);
        mark={...code.where(key),key,fn:stack.at(-1),value,gates};
        return {line:study.map.get(key),value};
      });
      if(key==='B44'&&!terminal)return false;
      if(key==='B49'){
        if(code.next()!==null)throw Error('Unexpected extra trial execution');
        return true;
      }
    }
  }
  function detail(){
    return {reach:{
      n,mode,seed,policy,history,peak,complete,success,strict,fault,hit,metric,upright,mark,
      root:d.qpos[2],head:d.xpos[3*cfg.head+2],contacts:d.ncon,finished:consumed,
      path:f32(path),target:f32(code.goal),nominal:f32(nominal),blend,pulses,group,
      positions:f32(d.geom_xpos),rotations:f32(d.geom_xmat),
      address:Int32Array.from(d.ten_wrapadr),count:Int32Array.from(d.ten_wrapnum),wrap:f32(d.wrap_xpos),
      active:f32(d.act),ctrl:f32(d.ctrl),action:code.action.slice(),levels:f32(code.provisional),
      debt:f32(code.debt),expected:f32(code.expected)
    }};
  }
  function readout(){
    return [[policy==='feedback'?t('Feedback','反馈'):t('Open loop','开环'),n+'/100'],
      [t('Fingertip','食指'),fmt(metric*1000,1)+' mm'],
      [t('Last 15','末 15 拍'),consumed?(success?t('Pass','通过'):t('Miss','未过')):n<86?'—':history.filter(Boolean).length+'/15'],
      [t('Peak','峰值'),peak==null?'—':fmt(peak)+' mm']];
  }
  reset();
  const task={observationOnly:true,visual:model,model:m,data:d,dt:.01,source:code.source,
    lines:study.lines,raw:code.raw,guide:study.guide,language:'Python · NumPy '+code.config.numpy,
    reset,readout,detail,tick,time:()=>d.time.toFixed(2)+' s',
    checkpoint:()=>mark?.key===(policy==='open'?'P20':'W118')
  };
  if(check)Object.assign(task,{code,config:cfg,measure:()=>({seed,n,hit,metric,upright,success,strict,peak,
    complete,fault,root:d.qpos[2],head:d.xpos[3*cfg.head+2]})});
  return task;
}
