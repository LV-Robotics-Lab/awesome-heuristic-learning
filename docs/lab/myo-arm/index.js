import {nested,entered} from '../calls.js';
import {world,anatomy} from './plant.js';
import {guide} from './guide.js';
import {preset} from './preset.js';

const f32=a=>Float32Array.from(a);
const fmt=(x,n=2)=>Number(x).toFixed(n);
const vec=(v,f=1)=>v.map(x=>fmt(x*f,f===1?3:1)).join(' ');
function* runFrame(path,i,fn){
  if(i===path.length){yield fn();return}
  yield* nested(path[i],runFrame(path,i+1,fn));
}

export async function load({options={},zh=false,signal=new AbortController().signal,check=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const {mj,m,d,cfg,code,snapshot,reset:init,save,restore}=await world(signal,check);
  const study=guide(t),model=anatomy(m,zh);
  let path,index,policy,sigma,n,j,N,ref,trace,nominal,stage,round,best,bestRound;
  let outcomes,mark,history,peak,metric,row,total,goal,window,hit;
  const current=()=>d.site_xpos.subarray(3*cfg.tip,3*cfg.tip+3);
  const position=k=>ref.subarray(k*3,k*3+3);
  const distance=()=>Math.hypot(current()[0]-goal[0],current()[1]-goal[1],current()[2]-goal[2]);
  const largest=a=>{
    const i=a.reduce((b,x,k)=>Math.abs(x)>Math.abs(a[b])?k:b,0);
    return model.anatomy.muscles[i]+' '+fmt(a[i],4);
  };
  function begin(phase){
    stage=phase;n=j=0;trace=[...current()];
    goal=position(0);metric=distance();hit=peak=null;history=[];
  }
  function reset(args=options){
    const p=args||options;
    ({path,index,policy,sigma}=preset(p.path,p.index,p.policy,p.sigma));
    ref=code.restart(path,index,policy,sigma);
    N=ref.length/3-1;init();
    round=total=0;mark=best=row=bestRound=null;outcomes=[];nominal=[];
    begin(policy==='rehearsed'?'prepare':'plan');
  }
  function integrate(){
    for(let k=0;k<10;k++){entered('mj_step');mj.mj_step(m,d)}
    total++;n++;metric=distance();hit=null;
    return fmt(d.time,2)+' s · '+d.ncon+t(' contacts',' 处接触');
  }
  function record(){
    metric=distance();
    if(stage!=='trial'&&n<150){trace.push(...current());return}
    if(stage!=='trial'&&n===150){trace=[...current()];return}
    trace.push(...current());j++;
    peak=Math.max(peak??0,metric*1000);hit=metric<.0125;
    const i=Math.floor((j-1)*30/N);
    history[i]=(history[i]??true)&&hit;
  }
  function update(key,v){
    switch(key){
      case 'T72':return v+' × 20 ms · '+path+' '+(index<0?t('Demo','示例'):'#'+index);
      case 'A29':entered('mj_copyState');save();return t('Saved at 3.00 s','已保存 3.00 s 状态');
      case 'A35':
        entered('mj_copyState');restore();round++;begin('trial');
        return round+'/9 · '+fmt(metric*1000)+' mm';
      case 'A38':
        if(stage==='trial')goal=position(j+1);
        d.ctrl.set(code.ctrl);metric=distance();entered('sigmoid_muscle_activation');
        return largest(d.ctrl);
      case 'A39':case 'T42b':return integrate();
      case 'A40':
        entered('mj_kinematics');mj.mj_kinematics(m,d);snapshot();record();
        return fmt(metric*1000)+' mm';
      case 'M99':return v+t(' rehearsals',' 轮预演');
      case 'M66':case 'M51':return v.join(' × ');
      case 'M26':return v+t(' smoothing passes',' 次平滑');
      case 'M67':return v+t(' commands',' 拍');
      case 'M72':return v===1?largest(code.provisional):v+' × 50';
      case 'M87':return vec(v,1000)+' mm';
      case 'M91':case 'M92':return vec(v);
      case 'M56':return 'RMSE '+fmt(v[1])+' · '+t('Peak ','峰值 ')+fmt(v[3])+' mm';
      case 'M112':outcomes.push(v);return fmt(v,3)+' mm';
      case 'M115':
        best=v;bestRound=round;nominal=trace.slice();
        return '#'+round+' · '+fmt(v,3)+' mm';
      case 'M119':return 'Δ '+fmt(v,4)+' · 60 ms';
      case 'T77':return t('Max pulse ','最大脉冲 ')+fmt(v,4);
      case 'T20':
        entered('mj_resetData');entered('mj_forward');init();begin('score');
        code.action.fill(0);code.provisional.fill(0);code.ctrl.fill(0);
        return t('Fresh start','重新开局');
      case 'T31':return v?t('Live fingertip feedback','实时指尖反馈'):t('Open loop','开环');
      case 'T33':return v[1]?'σ = 0.01 · '+v[0]:t('No noise','无噪声');
      case 'T40':return 'max |ε| '+fmt(v,4);
      case 'T41':
        goal=code.goal.slice();m.site_pos.set(goal,3*cfg.goal);metric=distance();
        return vec(Array.from(goal),1000)+' mm';
      case 'T42a':entered('sigmoid_muscle_activation');d.ctrl.set(code.ctrl);return largest(d.ctrl);
      case 'T42c':
        entered('mj_forward');mj.mj_forward(m,d);snapshot();metric=distance();
        return vec(Array.from(code.point),1000)+' mm';
      case 'T50':
        record();
        return n<=150?t('Warm-up ','准备 ')+n+'/150':fmt(metric*1000,3)+(hit?' < ':' ≥ ')+'12.5 mm';
      case 'T82':
        row=v;
        return (row.success?t('Pass','通过'):t('Miss','未过'))+' · '+fmt(v.peak_mm,3)+' mm';
      default:throw Error('Unknown arm stop '+key);
    }
  }
  function* tick(){
    for(;;){
      const msg=code.next();
      if(!msg)throw Error('Missing arm result');
      const [key,stack,gates,data]=msg;
      yield* runFrame(stack,0,()=>{
        const value=update(key,data);
        mark={...code.where(key),key,fn:stack.at(-1),value,gates};
        return {line:study.map.get(key),value};
      });
      if(key==='A40'||key==='T50')return false;
      if(key==='T82'){
        if(code.next()!==null)throw Error('Unexpected extra execution');
        return true;
      }
    }
  }
  function phase(){
    if(stage==='plan')return t('Plan','计划');
    if(stage==='trial')return t('Rehearsal ','预演 ')+round+'/9';
    if(stage==='prepare')return t('Prepare copy','预演准备');
    if(n<150)return t('Warm-up','准备');
    if(row)return row.success?t('Pass','通过'):t('Miss','未过');
    return policy==='feedback'?t('Feedback','反馈'):t('Open loop','开环');
  }
  const progress=()=>stage==='plan'?'—':stage!=='trial'&&n<150?n+'/150':j+'/'+N;
  function detail(){
    // A substep can expose an intermediate pose before the final sensor read.
    const sample=mark?.key==='A39'||mark?.key==='T42b'||mark?.key==='T42c';
    window=(stage==='trial'?t('Trial · ','预演 · '):t('Score · ','计分 · '))+
      (peak==null?t('Waiting','待测'):t('Peak ','峰值 ')+fmt(peak)+' mm');
    return {reach:{
      n,j,N,phase:phase(),stage,round,policy,mode:path,index,sigma,history:[...history],peak,metric,hit,
      complete:!!row,success:!!row?.success,finished:!!row,mark,window,
      status:progress()+(bestRound?' · '+t('Best #','最佳 #')+bestRound:''),
      best,bestRound,outcomes:[...outcomes],samples:total,
      path:f32(sample?[...trace,...current()]:trace),target:f32(goal),nominal:f32(nominal),reference:f32(ref),
      positions:f32(d.geom_xpos),rotations:f32(d.geom_xmat),
      address:Int32Array.from(d.ten_wrapadr),count:Int32Array.from(d.ten_wrapnum),wrap:f32(d.wrap_xpos),
      active:f32(d.act),ctrl:f32(d.ctrl),action:code.action.slice(),levels:f32(code.provisional)
    }};
  }
  function readout(){
    return [[phase(),progress()],[t('Tip error','指尖偏差'),fmt(metric*1000,2)+' mm'],
      [t('Peak','峰值'),peak==null?'—':fmt(peak,2)+' mm'],
      [t('Tolerance','门限'),row?(row.success?t('Pass','通过'):t('Miss','未过')):'< 12.5 mm']];
  }
  reset();
  const task={observationOnly:true,visual:model,model:m,data:d,dt:.02,source:code.source,
    lines:study.lines,raw:code.raw,guide:study.guide,language:'Python · NumPy '+code.config.numpy,
    reset,readout,detail,tick,time:()=>fmt(d.time,2)+' s',
    checkpoint:()=>stage==='score'&&n>=150&&mark?.key==='T50'
  };
  if(check)Object.assign(task,{code,config:cfg,measure:()=>({
    n,j,N,round,row,stage,total,metric,hit,ref,tip:current(),bestRound,peak,mark})});
  return task;
}
