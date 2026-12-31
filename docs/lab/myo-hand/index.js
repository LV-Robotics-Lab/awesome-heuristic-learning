import {engine} from '../elf3/physics.js';
import {invoke,entered} from '../calls.js';
import {controller,compute,asset} from './control.js';
import {guide} from './guide.js';
import {preset} from './preset.js';
const f32=v=>Float32Array.from(v);

function visual(model,cfg,zh){
  const parts=[],m=model;
  const read=(kind,i)=>{
    const k=m['name_'+kind+'adr'][i];
    return k<0?'':new TextDecoder().decode(m.names.subarray(k,m.names.indexOf(0,k)));
  };
  for(let id=0;id<m.ngeom;id++){
    if(m.geom_type[id]!==7)continue;
    const mesh=m.geom_dataid[id];
    const v=3*m.mesh_vertadr[mesh],f=3*m.mesh_faceadr[mesh];
    parts.push({id,body:read('body',m.geom_bodyid[id]),name:read('mesh',mesh),
      vertex:f32(m.mesh_vert.subarray(v,v+3*m.mesh_vertnum[mesh])),
      faces:Uint32Array.from(m.mesh_face.subarray(f,f+3*m.mesh_facenum[mesh]))});
  }
  return {anatomy:{parts,zh,muscles:cfg.muscles,tendons:cfg.tendons}};
}

function loadModel(mj,bytes){
  const path='/hand.mjb',vfs=new mj.MjVFS();
  mj.FS.writeFile(path,bytes);
  try{return mj.MjModel.from_binary_path(path,vfs)}
  finally{vfs.delete();mj.FS.unlink(path)}
}

function sites(data,ids,dst){
  const x=data.site_xpos;
  for(let i=0;i<ids.length;i++){
    const a=3*ids[i];dst.set(x.subarray(a,a+3),3*i);
  }
}

function observe(d,code,cfg){
  const o=code.obs;
  o.set(d.qpos);
  const v=d.qvel;
  for(let i=0;i<23;i++)o[23+i]=v[i]*.02;
  const x=code.tips,y=code.goals;
  sites(d,cfg.tips,x);sites(d,cfg.goals,y);
  o.set(x,46);
  for(let i=0;i<15;i++)o[61+i]=y[i]-x[i];
  o.set(d.act,76);
  return code.distances();
}

export async function load({options={},zh=false,signal=new AbortController().signal,check=false}={}){
  if(options?.myoTask==='arm')return (await import('../myo-arm/index.js')).load({options,zh,signal,check});
  if(options?.myoTask==='body')return (await import('../myo-body/index.js')).load({options,zh,signal,check});
  const t=(en,cn)=>zh?cn:en;
  const [mj,bytes,settings,code]=await Promise.all([engine(signal),asset('hand.bin',signal),
    asset('config.json',signal),controller(signal,check)]);
  const config=JSON.parse(new TextDecoder().decode(settings));
  const m=loadModel(mj,bytes),d=new mj.MjData(m);
  if(!m||m.nq!==23||m.nv!==23||m.nu!==39||m.na!==39||m.opt.timestep!==.002)
    throw Error('Unexpected MyoHand layout');
  // warning is a borrowed vector owned by MjData in the 3.11 bindings.
  const warnings=d.warning;
  function faulted(){
    for(let i=0;i<warnings.size();i++){
      const stat=warnings.get(i);
      try{if(stat.number>0)return true}finally{stat.delete()}
    }
    return false;
  }
  const study=guide(t),{lines,map}=study;
  const anatomy=visual(m,config.random,zh);
  anatomy.anatomy.tables=code.tables;
  let cfg,mode,seed,n,metric,point,costs,hit,success,strict,peak,history,done,fault,complete,mark,pulse;
  const src=code.source;
  const details={goals:new Float64Array(15),tips:new Float64Array(15)};
  function geometry(){
    sites(d,cfg.tips,details.tips);
    sites(d,cfg.goals,details.goals);
  }
  function reset(settings=options){
    ({mode,seed}=preset(settings?.mode??options.mode,settings?.seed??options.seed));
    cfg=config[mode];
    n=0;hit=success=strict=done=complete=fault=false;
    peak=null;history=[];mark=null;pulse=null;costs=null;
    code.restart(seed,cfg.bounds);
    mj.mj_resetData(m,d);
    d.qpos.set(cfg.qpos);d.qvel.set(cfg.qvel);
    const goal=code.goals;
    for(let i=0;i<5;i++)m.site_pos.set(goal.subarray(3*i,3*i+3),3*cfg.goals[i]);
    mj.mj_forward(m,d);mj.mj_forward(m,d);
    [metric,point]=observe(d,code,cfg);
    geometry();
  }
  function show(info){
    mark=info;
    if(info.kind==='cost')costs=info.data;
    if(info.kind==='index'){
      const row=info.data;
      const bank=info.src===471||info.src===451?'hold':[511,526,527].includes(info.src)?'correct':'burst';
      pulse={src:info.src,row,n,bank};
    }
  }
  function note(k,fn,value){
    mark={fn,value,kind:'environment'};
    return {line:map.get(k),value};
  }
  function* tick(){
    yield* compute(code,cfg,t,map,show);
    invoke('ReachEnvV0._apply_action',()=>{
      invoke('sigmoid_muscle_activation',code.stimulate);
      d.ctrl.set(code.excitation);
    });
    yield note(1001,'_apply_action','max '+Math.max(...d.ctrl).toFixed(4));
    invoke('_step_physics',()=>{
      for(let sub=0;sub<10;sub++){
        entered('mj_step');mj.mj_step(m,d);
      }
      entered('mj_forward');mj.mj_forward(m,d);
    });
    n++;geometry();
    // At the solver stop the hand has already moved. Display its current
    // geometric errors immediately. Do not read the next policy observation
    // or evaluate either verdict until the corresponding lines below.
    const delta=details.goals.map((g,i)=>g-details.tips[i]);
    metric=Math.hypot(...delta);
    point=Array.from({length:5},(_,i)=>1000*Math.hypot(...delta.subarray(3*i,3*i+3)));
    yield note(1002,'mj_step × 10',d.time.toFixed(3)+' s · '+t('contacts ','接触 ')+d.ncon);
    [metric,point]=invoke('get_obs_dict',()=>observe(d,code,cfg));
    yield note(1003,'get_obs_dict',t('worst ','最差 ')+Math.max(...point).toFixed(2)+' mm');
    const far=d.time>2*.02&&metric>cfg.limits*5;
    hit=invoke('multi_site_reach_reward',()=>metric<5*.0125);
    yield note(1004,'multi_site_reach_reward',(1000*metric).toFixed(2)+(hit?' < ':' ≥ ')+'62.5 mm');
    fault=faulted()||!code.obs.every(Number.isFinite)||Math.abs(d.time-n*.02)>1e-9;
    done=n===100||fault||far;
    if(n>=86){
      history.push(hit);
      peak=Math.max(peak??0,...point);
    }
    complete=n===100&&!far&&!fault;
    success=invoke('trial',()=>complete&&history.length===15&&history.every(Boolean));
    strict=complete&&peak<20;
    const value=done?(success?t('Pass','通过'):t('Miss','未通过'))+' · '+(peak===null?'—':peak.toFixed(2)+' mm'):
      n<86?n+' / 100':history.filter(Boolean).length+' / 15';
    yield note(1005,'trial',value);
    return done;
  }
  function detail(){
    return {reach:{
      n,mode,seed,metric,point,hit,history,peak,complete,success,strict,fault,mark,pulse,costs:mark?.kind==='index'||mark?.kind==='cost'?costs:null,
      tips:f32(details.tips),goals:f32(details.goals),
      positions:f32(d.geom_xpos),rotations:f32(d.geom_xmat),
      address:Int32Array.from(d.ten_wrapadr),count:Int32Array.from(d.ten_wrapnum),wrap:f32(d.wrap_xpos),
      active:f32(d.act),ctrl:f32(d.ctrl),action:code.action.slice(),levels:f32(code.levels)
    }};
  }
  function readout(){
    return [
      [t('Step','步数'),n+'/100'],
      [t('Combined','合并'),(metric*1000).toFixed(1)+' mm'],
      [t('Last 15','末 15 步'),done?(success?t('Pass','通过'):t('Miss','未过')):n>=86?history.filter(Boolean).length+'/15':'—'],
      [t('Each <20 mm','各指 <20 mm'),done?(strict?t('Pass','通过'):t('Miss','未过')):peak==null?'—':peak.toFixed(1)+' mm']
    ];
  }
  reset();
  const task={observationOnly:true,visual:anatomy,model:m,data:d,dt:.02,source:src,
    lines,raw:code.raw,language:'Python · NumPy '+code.config.numpy,guide:study.guide,reset,
    readout,detail,tick,time:()=>d.time.toFixed(2)+' s',
    checkpoint:()=>mark?.src===(mode==='fixed'?424:471)
  };
  if(check)Object.assign(task,{code,config,measure:()=>({seed,n,hit,metric,success,strict,peak,complete,fault,goals:code.goals.slice()})});
  return task;
}
