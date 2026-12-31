import {invoke,nested} from '../calls.js';
import {Scene} from '../jepa2265/scene.js';
import {driveArm} from '../jepa2265/run.js?v=motion';
import {physics} from '../jepa2265/simulation.js?v=motion';
import {files} from './pins.js';
import {controller} from './runtime.js';

class Table extends Scene{
  metrics(){
    // The original Table only translates the evaluator's origin. Nothing
    // changes at the grippers, in the camera, or in the perturbation code.
    const m=super.metrics();
    if(!this.verdict&&!this.scoring)return m;
    const row=this.sim.trial.order;
    const errors=Array.from(row,(letter,i)=>
      Math.hypot(this.x(letter)-this.origin-(90*i-135),this.y(letter)+75));
    return {...m,mm:Math.max(...errors),errors};
  }
  reset(){super.reset();this.origin=0;this.scoring=false}
  finish(){this.scoring=true;return super.finish()}
}

function carriage(mj,xml,initial){
  const vfs=new mj.MjVFS();
  let m;
  try{m=mj.MjModel.from_xml_string(xml,vfs)}finally{vfs.delete()}
  if(!m||m.nq!==1||m.opt.timestep!==.002)throw Error('Unexpected rail');
  const d=new mj.MjData(m);
  let k=0,limit=false;
  return {
    reset(){
      mj.mj_resetData(m,d);
      d.qpos[0]=initial[0];d.qvel[0]=initial[1];m.qpos_spring[0]=initial[2];
      k=0;limit=false;
    },
    get step(){return k},get hit(){return limit},get x(){return d.qpos[0]*1000},
    advance(){
      if(k>=240)throw Error('End of guide');
      invoke('mj_step',()=>mj.mj_step(m,d));k++;
      if(k>120)limit||=d.nefc>0;
    },
    dispose(){d.delete();m.delete()}
  };
}

const formats=a=>a.map(x=>x.toFixed(2)).join(' ');
const slot=k=>'JEPA'[k];
export async function experiment(mj,opts,t,signal){
  const {layout,kind,twin,task,method}=opts;
  const sim=await physics(mj,new URL('./start/',import.meta.url),layout,files['start/files.json'],signal);
  const trial=sim.trial;
  if(trial.task!==task||trial.kind!==kind||!['jepa','jepa_perturbation'].includes(task))throw Error('Scene mismatch');
  const code=await controller(trial,method,twin,signal);
  const table=new Table(sim,code);
  const arm=driveArm(sim,code,table,t);
  const moving=trial.starts.length>0;
  const rail=moving?carriage(mj,code.rail,trial.starts[twin]):null;
  let ready,photo,past,positions,feature,columns,estimate,truth,stage,cursor,dirty,match,appeared;
  function reset(){
    arm.reset();rail?.reset();
    ready=false;photo=feature=columns=estimate=truth=cursor=null;
    past=[];positions=[];stage='';dirty=true;match=null;appeared=false;
  }
  reset();
  function stop(kind,value,hold=0){
    stage=kind;
    return {kind,value,hold};
  }
  function* until(tick){
    while(rail.step<tick){
      invoke('Rail.advance',()=>rail.advance());
      // The state during the hidden interval stays off the sensor display.
      const k=rail.step;
      yield stop('spring',(2*k-240)+' ms',k<=120?.004:.003);
    }
  }
  function* prepare(){
    photo=invoke('photograph',()=>code.photo());
    dirty=true;
    yield stop('photo','320 × 240 × 3',.37);
    if(moving){
      for(let i=0;i<3;i++){
        yield* until(i*60);
        const pixels=invoke('camera.history',()=>code.capture(i));
        past.push(pixels);
        positions.push(rail.x);
        dirty=true;
        yield stop('capture','H['+i+']  '+(120*i-240)+' ms',.48);
      }
    }
    invoke('policy',()=>code.configure(past));
    yield stop('init',code.file,moving?.13:.33);
    if(moving){
      for(let j=0;j<4&&estimate===null;j++){
        const [key,val,visits,line]=invoke('policy.send',()=>code.resume());
        cursor={visits,line};
        if(key==='feature'){
          feature=val;
          yield stop('feature',formats(feature),.42);
        }else if(key==='match'){
          columns=val;
          yield stop('match',columns.map((c,i)=>slot(i)+'→'+(c+1)).join(' '),.36);
        }else if(key==='predict'){
          estimate=val;
          if(!Number.isFinite(val))throw Error('Invalid prediction');
          yield stop('predict',val.toFixed(3)+' mm',.78);
        }else throw Error('Expected prediction, received '+key);
      }
      if(estimate===null)throw Error('Forecast missing');
      // Finish advancing the unobserved guide only *after* the estimate.
      yield* until(240);
      truth=rail.x;table.origin=truth;
      const diff=Math.abs(estimate-truth);
      yield stop('reveal',truth.toFixed(3)+' mm   Δ '+diff.toFixed(3),.82);
    }
    ready=true;
    cursor=null;
    yield stop('scene',t('Arm clock','双臂时钟')+' 0.000 s',.2);
  }
  function* tick(){
    if(!ready){
      yield* nested('prepare',prepare());
      return false;
    }
    for(const {kind:key,value} of arm.tick()){
      if(key==='slot')match=code.slots.at(-1);
      if(key==='action')appeared=true;
      yield stop(key,value,key==='step'?.002:key==='see'?.12:key==='slot'?.38:key==='monitor'?.62:0);
    }
    return table.verdict!==null;
  }
  function readout(){
    if(table.verdict){
      const r=table.verdict;
      return [[t('Worst gap','最大误差'),r.mm?.toFixed(2)+' mm'],[t('Angle','角度'),r.deg?.toFixed(2)+'°'],
        [t('Result','判定'),r.success?t('Pass','通过'):t('Miss','未通过')]];
    }
    if(!ready&&moving)return [[t('Pair','配对'),'#'+layout+' · '+('AB'[twin])],
      [t('RGB','图像'),past.length+' / 3'],
      [t('Look ahead','预测时距'),'+240 ms']];
    if(stage==='monitor'){
      const [i,col,err,gap]=code.checks.at(-1);
      return [[t('Checked','检查'),slot(i)+' → '+(col+1)],[t('Surprise','预测误差'),err.toFixed(5)],
        [t('Residual','目标残差'),gap.toFixed(5)]];
    }
    return [[t('Place','落位'),match?slot(match[0])+' → '+(match[1]+1):'—'],
      [t('RGB','图像'),table.samples.length],[sim.meta.shift?t('Moves','扰动'):t('Steps','指令'),sim.meta.shift?table.shifts.length+' / 2':table.steps]];
  }
  function detail(){
    const {paired}=arm.detail();
    const images=dirty?{photo,past}:null;
    dirty=false;
    return {paired, motion:{ready,stage,cursor,images,seen:past.length,positions,feature,columns,estimate,truth,
      x:rail&&rail.step<=120?rail.x:null,k:rail?.step??0,hit:truth==null?null:rail?.hit,
      slots:code.slots,checks:code.checks,verdict:table.verdict,appeared}};
  }
  return {sim,table,code,rail,tick,reset,detail,readout,
    time:()=>!ready&&rail?(2*rail.step-240)+' ms':sim.data.time.toFixed(3)+' s',
    diagnostic:()=>({estimate,truth,positions,hit:rail?.hit,slots:code.slots,checks:code.checks,cameras:table.samples}),
    dispose(){arm.dispose();rail?.dispose()}};
}
