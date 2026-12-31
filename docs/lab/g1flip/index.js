import {engine,source} from './loader.js';
import {instrument} from './observe.js';
import {explain} from './notes.js';
import {invoke,nested} from '../calls.js';

export async function load({mj,zh=false,signal,options={}}){
  const {turns=2,ground:index=0,extended=false}=options;
  if(![1,2,3].includes(turns)||!Number.isInteger(index)||index<0||index>7)throw Error('Unknown G1 preset');
  const {physics,model,ground,audit,sources}=await engine(signal);
  const surface=ground.GROUNDS[index];
  const {keys,lines,guide}=explain(turns,zh);
  const api=instrument(mj);
  const t=(en,cn)=>zh?cn:en;
  const label=zh?{ready:'准备',load:'下蹲',push:'蹬地',launch:'离地',tuck:'团身',open:'展体',absorb:'缓冲',recover:'起身',stand:'站稳'}:
    {ready:'Ready',load:'Load',push:'Push',launch:'Lift',tuck:'Tuck',open:'Open',absorb:'Absorb',recover:'Recover',stand:'Stand'};
  const primary=turns===1?'controller':'multiple/controller';
  // Sending all raw modules once also makes every calibration table inspectable.
  const files=[primary,...Object.keys(sources).filter(k=>!['xml','glb',primary].includes(k)).sort()];
  const typed=files.map(k=>({name:k+'.ts',text:sources[k],href:source(k)}));
  const {RAD,CHANNEL:ch,STRIDE,PART_NAMES:parts}=model;
  const duration=extended?9500:physics.DURATION+(turns-1)*400;
  const pretty=x=>x.toFixed(1)+'°';
  let sim,live,ms,phase,pose,contactMask,motion,score,height,pitch,base,lift,kind,first=true;
  function reset(){
    sim?.return();
    sim=physics.solve(api,sources.xml,surface,{turns,duration});
    let start;
    do{
      start=sim.next();
      if(start.done)throw Error('Missing solver start');
    }while(start.value.kind!=='start');
    live=start.value.live;
    api.trial=live.trial;
    ms=0;lift=1;phase='ready';height=0;motion=score=null;kind='start';
    pose=new Float32Array(STRIDE);
    base=pitch=model.unwrap(4*RAD,torso());
    contactMask=probe();
  }
  function torso(){
    const axes=live.data.xmat,i=(model.TORSO+1)*9;
    return Math.atan2(axes[i+2],axes[i]);
  }
  function probe(){
    const p=live.data.geom_xpos;
    return live.feet.reduce((mask,i,k)=>mask|((live.plane.clearance(p,i)<=0?1:0)<<k),0);
  }
  const active=new Set(['rest','crouch','drive','land','fly']);
  function valueOf(e){
    const {s,data}=live;
    switch(e.kind){
      case 'sense':ms=e.t;pitch=e.torsoPitch;return pretty(pitch/RAD)+' · '+s.vz.toFixed(3)+' m/s';
      case 'sole':contactMask=e.mask;return s.contacts+'/8 · '+(1000*s.footClearance).toFixed(2)+' mm';
      case 'limits':return e.maxMotorSpeed.toFixed(2)+' rad/s';
      case 'air':return e.air+' ms';
      case 'plan':return e.plan.at+' ms · '+pretty(e.plan.ankle);
      case 'phase':phase=e.phase;return label[phase];
      case 'frame':height=e.height;lift=e.lastGround+1;return data.subtree_com[5].toFixed(3)+' m';
      case 'step':ms=e.t;return (ms*.001).toFixed(3)+' s';
      case 'end':return score.passed?t('Stable','站稳'):t('Failed','未通过');
      default:
        if(!active.has(e.kind))throw Error('Unknown G1 event '+e.kind);
        return t('L knee ','左膝 ')+data.ctrl[3].toFixed(1)+' N·m';
    }
  }
  function* resume(){
    // A tick stops after one live physics step. Trial steps run only in
    // private data and never advance the renderer or its clock.
    for(;;){
      const point=sim.next();
      if(point.done){
        motion=point.value;
        score={passed:invoke('completed',()=>audit.completed(motion)),height:motion.height,
          rotation:audit.aerialRotation(motion),crossings:audit.turnCrossings(motion),
          flight:motion.touchdown-motion.liftoff,duration:motion.duration,phase:motion.phases.at(-1)?.phase};
        kind='end';yield {line:keys.get(kind),value:valueOf({kind})};
        return true;
      }
      const e=point.value;
      kind=e.kind;
      yield {line:keys.get(kind),value:valueOf(e),hold:active.has(kind)?.001:0};
      if(kind==='step')return false;
    }
  }
  function* tick(){return yield* nested('solve',resume())}
  // At the step break the live bodies have moved, but update() has not
  // sampled the new sensors yet. Read display-only values from that pose.
  const afterStep=()=>kind==='step'||kind==='start';
  const angle=()=>(base-(afterStep()?model.unwrap(pitch,torso()):pitch))/RAD;
  function checkpoint(){
    if(turns===1)return kind==='plan';
    if(kind!=='fly'||ms<=lift)return false;
    const k=lift*STRIDE;
    return Math.min(live.frames[k+ch.torsoPitch]-pitch,live.frames[k+ch.pitch]-live.s.pitch)>=2*Math.PI;
  }
  function detail(){
    if(motion){
      pose.set(motion.frames.subarray(duration*STRIDE));
    }else{
      physics.record(pose,0,live.s,live.data,pitch);
      if(afterStep()||kind==='sense'){
        contactMask=probe();
        pose[ch.clearance]=live.plane.lowest(live.data.geom_xpos);
      }
    }
    const contacts=contactMask.toString(2).split('1').length-1;
    const g1flip={pose:pose.slice(ch.pose),com:pose.slice(0,3),contacts,contactMask,ms,phase,
      kind,score,height,angle:angle(),knee:pose[ch.torque+3],clearance:pose[ch.clearance],
      opening:live.controller.plan?.at};
    if(first){
      Object.assign(g1flip,{glb:sources.glb,ground:surface,parts,turns,axes:'three'});
      first=false;
    }
    return {g1flip};
  }
  function readout(){
    const state=score?(score.passed?t('Stable','站稳'):t('Failed','未通过')):label[phase];
    const h=score?.height??live.data.subtree_com[5];
    return [[t('Phase','阶段'),state],[t('Net turn','总转角'),pretty(angle())],
      [score?t('Peak','峰值'):t('CoM','质心'),h.toFixed(3)+' m']];
  }
  reset();
  return {dt:model.DT,observationOnly:true,paceByEvent:true,visual:{typed},raw:sources[primary],
    source:source(primary),language:'TypeScript',lines,guide,readout,detail,checkpoint,reset,tick,
    time:()=> (ms*.001).toFixed(3)+' s',motion:()=>motion,close:()=>sim?.return()};
}
