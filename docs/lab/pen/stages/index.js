import {entered,invoke,nested} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,penAxis,sceneBytes} from '../index.js?v=drag1';
import {plant} from '../inputs.js?v=dex';
import {interpreter,starts} from './source.js?v=paired';
import {plan} from './options.js?v=paired';
import {describe} from './guide.js';

const numbers=row=>row.map(x=>x.toFixed(3)).join(' ');
const matrix=x=>x.length+' × 22';

export function simulation(mj,cfg,program,release,t){
  const {model:m,data:d}=mj;
  const [radius,half]=m.geom_size.slice(144,146);
  if(m.nq!==29||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005||
     Math.abs(radius*2000-(cfg.wide?17.6:16))>1e-6)throw Error('Unexpected Unitree hand model');
  const {guide,lines,indices:K}=describe(cfg,program,t);
  const staticLoss=m.dof_frictionloss.slice(0,22);
  const {kinetic,span,speed}=plant;
  const spin=cfg.key==='spin',skip=cfg.variant==='skip';
  let sample,eye,output,observation,cur,prev,axisSum,k,step,touch,floor,score,seq,goal;
  const turns=()=>Math.abs(axisSum)/(2*Math.PI);
  function reset(seed=cfg.sample){
    sample=release(cfg,Number(seed));
    m.dof_frictionloss.set(staticLoss);
    mj.mj_resetData(m,d);
    d.qpos.fill(0,0,22);
    d.qpos.set(sample.q,22);
    mj.mj_forward(m,d);
    prev=penAxis(d.qpos);
    eye=output=seq=goal=cur=touch=floor=score=null;
    observation={seed:Number(seed)};
    axisSum=k=step=0;
  }
  function* decide(){
    program.start(eye);
    let intro,loop,poses,bucket,weak;
    for(let record;(record=program.resume());){
      const [name,x,indices,calls,opening]=record;
      for(const [func,n] of Object.entries(calls))for(let i=0;i<n;i++)entered(func);
      let text;
      if(name==='e')text=numbers(x);
      if(name==='z'){
        bucket=observation.bucket=x;
        text='z = '+x;
      }
      if(name==='s'){
        weak=observation.weak=x;
        text='b/a = '+(eye[4]/eye[3]).toFixed(3)+' · '+(weak?'True':'False');
      }
      if(name==='t')text=x.length+' · '+numbers(x.slice(0,3))+'…';
      if(name==='L')text=matrix(x)+' · '+indices.slice(0,8).join(' ')+'…';
      if(name==='_intro'){
        intro=x;observation.intro=x.length;
        if(spin){
          if(opening?.length!==2)throw Error('Missing opening reads');
          for(const [i,g] of opening.entries()){
            const decoded=k=>program.values[k]/40%4-2.225;
            for(let j=0;j<22;j++){
              const composed=decoded(g.first+32*j)+g.scale*decoded(g.shared+32*j);
              if(Math.abs(x[24*i][j]-composed)>1e-12)throw Error('Opening read mismatch');
            }
          }
          observation.openingReads=opening;
        }
        text=x.length?t(x.length+' ticks',x.length+' 拍')+' · '+numbers(x[0].slice(0,3))+'…':t('No hold','无等待');
      }
      if(name==='_loop'){
        loop=x;poses=indices;observation.loop=x.length;
        if(cfg.look){
          // 365b returns 48 rows. Recover the initial tick from the actual first pose and run length.
          const remaining=poses.findIndex(p=>p!==poses[0]);
          if(remaining<1||remaining>6)throw Error('Unexpected pose duration');
          observation.tick=6*poses[0]+6-remaining;
        }
        text=matrix(x)+' · '+indices.slice(0,8).join(' ')+'…';
      }
      if(text===undefined)throw Error('Unexpected Python statement');
      yield {line:K[name],value:text};
    }
    if(!loop?.length||loop.length!==poses.length||!intro||
       [...intro,...loop].some(row=>row.length!==22||row.some(v=>!Number.isFinite(v)))||
       poses.some(p=>!Number.isInteger(p)||p<0||p>7))throw Error('Invalid target sequence');
    return {intro,loop,poses,bucket,weak};
  }
  function substep(){
    for(let j=0;j<22;j++)m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-((d.qvel[j]/speed)**2));
    invoke('mj_step',()=>mj.mj_step(m,d));
    ++step;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    const bottom=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(bottom)||mj.warning())score={passed:false,warning:true};
    else if(bottom<=0){
      floor=step;
      score={passed:false};
    }else{
      if(!touch&&mj.contact(48))touch=step;
      axisSum+=prev[0]*y-prev[1]*x;
      prev=axis;
    }
  }
  function* tick(){
    if(!seq){
      eye=invoke('release_observation',()=>sample.eye.slice());
      yield {line:K.reading,value:numbers(eye)};
      if(cfg.look){
        observation.measured=eye;
        eye=invoke('mask_observation',()=>cfg.sensor(eye));
        yield {line:K.sensor,value:numbers(eye)};
      }
      const packed=invoke('read_literal',()=>program.values);
      yield {line:K.packed,value:'22 × '+packed.length/22+' · '+packed.slice(0,4).join(' ')+'…'};
      output=yield* nested('play',decide());
      seq=output;
      yield {line:K.reply,value:(cfg.look?t('Tick ','起拍 ')+observation.tick+' · ':'')+output.intro.length+' + '+output.loop.length+t(' ticks',' 拍')};
      if(skip){
        seq={...output,intro:[]};
        yield {line:K.skip,value:output.intro.length+' → 0'};
      }
    }
    const n=seq.intro.length,looping=k>=n;
    const i=looping?(k-n)%seq.loop.length:k;
    const row=looping?seq.loop[i]:seq.intro[i];
    const column=looping?seq.poses[i]:spin?seq.bucket:seq.poses[0];
    const stage=looping?'spin':spin?(k<24?'catch':'adjust'):'hold';
    cur={stage,column,k,i,n,reads:spin&&!looping?observation.openingReads[k<24?0:1]:null};
    yield {line:K.select,value:(looping?'loop':'intro')+'['+i+'] · '+t('column ','第 ')+column+t('',' 列')};
    for(let j=0;j<22;j++)d.ctrl[j*2]=row[j];
    goal={...cur,row};
    yield {line:K.apply,value:numbers(row.slice(0,3))+'… rad'};
    for(let j=0;j<4&&!score;j++)invoke('substep',substep);
    if(++k===3000&&!score)score={passed:!!touch&&turns()>=10};
    yield {line:K.step,value:d.time.toFixed(3)+' s · '+turns().toFixed(2)+t(' turns',' 圈')};
    return !!score;
  }
  function detail(){
    return {opening:{...observation,eye,cur,goal,touch,floor,step,score,
      actual:Array.from(d.qpos.subarray(0,22))}};
  }
  function readout(){
    const time=n=>n?(n*.005).toFixed(3)+' s':'—';
    const stage=goal?({hold:t('Hold','等待'),spin:t('Spin','旋转'),catch:t('Catch','接笔'),adjust:t('Adjust','调整')})[goal.stage]:'—';
    const verdict=score?.passed?t('Pass','通过'):floor?t('Dropped','落地'):score?.warning?t('Warning','异常'):t('Fail','失败');
    return [[t('Turns','有效圈数'),turns().toFixed(2)],
      cfg.look?[t('Start tick','起始拍'),observation.tick??'—']:[t('First touch','首次接触'),time(touch)],
      score?[t('Result','结果'),verdict]:[t('Action','动作'),stage]];
  }
  reset();
  return {mj,model:m,data:d,camera,tick,readout,reset,detail,guide,lines,raw:program.raw,
    language:'Python',source:cfg.source,dt:.02,fixPhase(){},startTick:()=>observation.tick??null,poseIndex:()=>goal?.column,
    checkpoint:()=>goal?.stage==='spin'||!!score,getObservation:()=>eye,
    targets:()=>output&&[...output.intro,...output.loop],
    result:()=>({turns:turns(),tick:observation.tick,step,touch,floor,score,weak:seq?.weak,bucket:seq?.bucket,
      intro:seq?.intro?.length,loop:seq?.loop?.length}),destroy:()=>m.delete()};
}
export async function load({zh,signal=new AbortController().signal,options,accelerate=true}){
  const cfg=plan(options.grip);
  if(!cfg)throw Error('Unknown pen comparison');
  const [physics,bytes,release,program]=await Promise.all([solver(signal,accelerate),sceneBytes(signal,cfg.wide),
    starts(signal,cfg.wait),interpreter(signal).then(py=>py.open(cfg))]);
  signal.throwIfAborted();
  return simulation(world(physics,bytes),cfg,program,release,(en,cn)=>zh?cn:en);
}
