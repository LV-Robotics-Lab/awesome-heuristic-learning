import {entered,invoke,nested} from '../../calls.js';
import {camera,sceneBytes,penAxis} from '../index.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {plant} from '../inputs.js';
import {programs,source} from './source.js';
import {manifest} from './inputs.js';
import {track} from './score.js';
import {describe} from './guide.js';

const values=row=>row.map(x=>x.toFixed(3)).join(' ');
export function simulation(mj,base,program,t){
  const {model:m,data:d}=mj;
  if(m.nq!==29||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005)throw Error('Unexpected hand');
  const {lines,keys,guide}=describe(base,t);
  const initial=m.dof_frictionloss.slice(0,22),{kinetic,span,speed}=plant;
  let sample,r,i,score,sequence;
  function reset(seed=manifest.seeds[0]){
    sample=program.release(seed);
    mj.mj_resetData(m,d);
    m.dof_frictionloss.set(initial);
    d.qpos.set(sample.q,22);
    d.qpos.fill(0,0,22);
    mj.mj_forward(m,d);
    score=track();i=0;sequence=null;
    r={seed:Number(seed),step:0,touch:0,warning:false,floor:0,at:0,...score.sample(d.qpos,penAxis(d.qpos),0)};
  }
  function* decide(){
    const [events,intro,loop]=program.plan(r.eye);
    for(const [key,line,x,calls] of events){
      for(const path of calls)entered(path);
      r.at=line;
      let value;
      if(key==='pose')value=values(x.slice(0,2))+' mm · '+x[2].toFixed(3)+' m';
      if(key==='angles')value=x.map(v=>v.toFixed(2)+'°').join(' · ');
      if(key==='table')value=base?x[0]+' × 22':x[0]+' B';
      if(key==='catch'){r.opening=x[0];value='i = '+x[0]}
      if(key==='pull'){r.pull=x[1];value=x[0].toFixed(1)+' mm · k = '+x[1]}
      if(key==='holds')value=x.join(' ');
      if(key==='return'){
        [r.intro,r.loop]=x;
        value=x.join(' + ')+t(' ticks',' 拍');
      }
      if(value===undefined)throw Error('Unknown play event');
      yield {line:keys[key],value,hold:.21};
    }
    return {intro,loop};
  }
  function advance(){
    for(let j=0;j<22;j++)m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-((d.qvel[j]/speed)**2));
    invoke('mj_step',()=>mj.mj_step(m,d));
    r.step++;
    if(!r.touch&&mj.contact(48))r.touch=r.step;
    if(mj.warning()||!Number.isFinite(d.qpos[24])){r.warning=true;return}
    const v=penAxis(d.qpos);
    Object.assign(r,score.sample(d.qpos,v,r.step));
    // Contact geometry is evaluated at the previous 5 ms state.
    const axis=v[2];
    if(!r.floor&&d.qpos[24]<=.115*Math.abs(axis)+.008*Math.sqrt(Math.max(0,1-axis**2)))r.floor=r.step+1;
  }
  function* tick(){
    if(!sequence){
      r.eye=invoke('release_observation',()=>sample.eye.slice());
      yield {line:keys.eye,value:values(r.eye),hold:.22};
      sequence=yield* nested('play',decide());
    }
    r.at=0;
    const spin=i>=r.intro;
    const idx=spin?(i-r.intro)%r.loop:i;
    const row=(spin?sequence.loop:sequence.intro)[idx];
    r.spin=spin;r.index=idx;
    yield {line:keys.choose,value:(spin?'loop':'intro')+'['+idx+']'};
    for(let j=0;j<22;j++)d.ctrl[j*2]=row[j];
    r.target=row;
    yield {line:keys.write,value:values(row.slice(0,3))+'… rad'};
    for(let j=0;j<4&&!r.warning;j++){
      invoke('advance',advance);
      yield {line:keys.step,value:r.step+' / 12000 · '+d.time.toFixed(3)+' s',hold:.005};
    }
    i++;
    const ended=r.warning||r.floor&&r.floor<=r.step||i===3000;
    if(ended)r.score=invoke('score',()=>score.finish(r));
    yield {line:keys.measure,value:r.score?status():r.tilt.toFixed(1)+'° · '+r.effective.toFixed(3)};
    return !!ended;
  }
  function status(){
    if(r.warning)return t('Warning','异常');
    if(r.floor&&r.floor<=r.step)return t('Dropped','落地');
    if(r.score)return r.score.horizontal?t('Horizontal pass','水平通过'):r.score.passed?t('Task pass only','仅原任务通过'):t('Fail','失败');
    return r.spin?t('Spin','旋转'):t('Catch','接笔');
  }
  function readout(){
    return [[t('Effective turns','有效圈数'),r.effective.toFixed(2)],[t('Tilt','倾角'),r.tilt.toFixed(1)+'°'],
      [r.score?t('Result','判定'):t('Phase','阶段'),status()]];
  }
  reset();
  return {mj,model:m,data:d,camera,dt:.02,paceByEvent:true,tick,reset,readout,lines,guide,
    language:'Python',source,raw:program.raw,fixPhase(){},checkpoint:()=>!!r.spin||!!r.score,
    detail:()=>({swivel:{...r,actual:Array.from(d.qpos.subarray(0,22))}}),
    destroy(){program.destroy();m.delete()}};
}

export async function load({zh,signal=new AbortController().signal,options,accelerate=true}){
  const base=options.grip==='swivel-base';
  const [engine,bytes,p]=await Promise.all([solver(signal,accelerate),sceneBytes(signal,false),programs(base,signal)]);
  signal.throwIfAborted();
  return simulation(world(engine,bytes),base,p,(en,cn)=>zh?cn:en);
}
