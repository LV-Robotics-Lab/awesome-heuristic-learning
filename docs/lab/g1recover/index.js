import {compile,graphics} from './model.js';
import {Episode,isGrace,validate} from './episode.js';
import {source,info} from './original.js';
import {explain} from './notes.js';

function originals(mode){
  const main=mode==='walk'?'g1_standalone':isGrace({mode})?'lv3_graceful_policy':'g1_fall_recovery_walk';
  const files=['g1_hl/'+main+'.py'];
  if(isGrace({mode}))files.push('g1_hl/eval_lv3.py','g1_hl/params/best_lv3_graceful.json');
  else if(mode!=='walk')files.push('g1_hl/standup_chains.py','g1_hl/policy.py');
  return [...new Set([...files,...Object.keys(source)])].map(path=>{
    const robot=path.endsWith('.xml');
    const where=robot?'unitreerobotics/unitree_mujoco/blob/'+info.robot+'/unitree_robots/g1/':
      'ottoctrl/zero-nn-humanoid/blob/'+info.policy+'/';
    return {name:path.replace(/^g1_hl\//,''),text:source[path],href:'https://github.com/'+where+path};
  });
}

function meter(t){
  const f=x=>x.toFixed(2),pair=(a,b)=>f(a)+' / '+f(b)+' N·m',angle=a=>f(a)+' rad';
  const pass=b=>b?t('Pass','通过'):t('Fail','未过');
  return (key,[a,b,c,ok])=>{
    switch(key){
      case 'detect':return f(a)+' · '+(a>0?t('Chest up','面朝上'):t('Chest down','面朝下'));
      case 'damp':return f(a)+' N·m';
      case 'rollTarget':case 'align':return f(a)+' s · '+angle(b);
      case 'heading':return angle(a)+' · '+f(b)+' s';
      case 'mix':return (100*a).toFixed(0)+'% · '+f(b)+' N·m';
      case 'impulse':return 'Δv ('+f(a)+', '+f(b)+') m/s';
      case 'attitude':return f(a)+' / '+f(b)+' m/s · '+angle(c);
      case 'command':case 'filter':return f(a)+' / '+f(b)+' m/s · '+f(c)+' rad/s';
      case 'targets':return f(a)+' / '+f(b)+' rad';
      case 'phase':return t('Left ','左 ')+f(a)+t(' · Right ',' · 右 ')+f(b);
      case 'cadence':return f(a)+' Hz · +'+f(b);
      case 'height':return f(a)+' m · '+f(b)+' m/s';
      case 'rough':return f(a)+' · '+t('Weight ','权重 ')+f(b);
      case 'step':case 'hold':return a.toFixed(3)+' s · '+b.toFixed(3)+' m';
      case 'test':return pass(a)+' · '+f(b)+' s · '+f(c)+' m';
      case 'bounds':return (ok?t('Up','直立'):pass(false))+' · '+f(a)+' m · '+f(b)+' / '+angle(c);
      case 'end':return pass(c)+' · '+f(a)+' m · '+f(b)+' m/s';
      default:return pair(a,b);
    }
  };
}
const stages={
  start:['Ready','准备'],roll:['Roll over','翻身'],settle:['Settle','俯卧缓冲'],pushUp:['Push up','撑地'],
  kneel:['Half kneel','单膝跪地'],rise:['Rise','起立'],stand:['Stand','站稳'],walk:['Walk','行走'],
  0:['Forward','前进'],1:['Turn left','左转'],2:['Turn right','右转'],3:['Side left','左移'],
  4:['Side right','右移'],5:['Stop','停步'],6:['Back up','后退'],push:['Walk','行走'],down:['Fell','跌倒']
};

export async function load({mj,zh=false,options={},signal}){
  const opt=validate(options),mode=opt.mode,t=(en,cn)=>zh?cn:en;
  const model=await compile(mj,signal,isGrace(opt));
  const episode=new Episode(mj,model,opt),d=episode.data;
  const {keys,lines,guide}=explain(mode,zh),format=meter(t);
  const g1mesh=graphics(mj,model),typed=originals(mode);
  let mask=0,other=0;
  function reset(){mask=other=0;episode.reset()}
  function renderExtras(render){
    // The worker has just recomputed this separate pose with mj_fwdPosition.
    // Its contacts therefore belong to the frame on screen, not the incoming
    // state of the preceding integration step.
    mask=other=0;
    const contacts=render.contact;
    for(let i=0;i<render.ncon;i++){
      const c=contacts.get(i),g=c.geom;
      if(c.dist>0||g[0]!==0&&g[1]!==0)continue;
      const k=g1mesh.soles.indexOf(g[0]===0?g[1]:g[0]);
      if(k>=0)mask|=1<<k;
      else other++;
    }
  }
  function detail(){
    const r=episode.report(),push=episode.push;
    return {recovery:{mode,mask,other,phase:episode.phase,steps:r.steps,updates:r.updates,
      push:push&&episode.elapsed-push.t<.32?push:null,cmd:episode.command,passed:r.passed,check:r.check,
      distance:r.distance,speed:r.speed,height:d.qpos[2],rmse:r.rmse,firstFailure:r.failure}};
  }
  function readout(){
    const {phase}=episode;
    const label=episode.push&&episode.elapsed-episode.push.t<.32?t('Push','受推'):t(...stages[phase]);
    return [[t('Phase','阶段'),label],[t('Pelvis','骨盆高度'),d.qpos[2].toFixed(3)+' m'],
      [t('Speed','水平速率'),Math.hypot(d.qvel[0],d.qvel[1]).toFixed(2)+' m/s']];
  }
  function checkpoint(){
    if(mode==='push')return episode.last==='impulse';
    if(mode==='omni')return episode.command?.[3]===3&&episode.last==='command';
    if(mode==='walk')return episode.elapsed>=1&&episode.last==='phase';
    return episode.last==='mix'&&episode.elapsed>=(mode==='supine'?6.55:3.65);
  }
  return {model,data:d,dt:.004,paceByEvent:true,visual:{typed,g1mesh},raw:typed[0].text,
    language:'Python · NumPy',source:typed[0].href,lines,guide,tick:()=>episode.tick(keys,format),reset,
    readout,renderExtras,detail,checkpoint,time:()=>episode.elapsed.toFixed(3)+' s',
    report:()=>episode.report(),close:()=>{episode.close();model.delete()}};
}
