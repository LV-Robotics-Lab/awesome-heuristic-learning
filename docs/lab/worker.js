import {tables} from './tables.js?v=twogrips1';
import {Runner} from './runner.js?v=traffic1';

let runner, task, mj, renderState, renderModel;
async function loadPhysics(id){
  const table=id==='dyno-g1'||id==='dex5s-pair'||id==='codetrack'||id==='zero-nn-g1'||id==='g1flip'||id==='kori-locomotion'||id==='dex-keypoints'||id==='cyberdex'||tables[id]?.physics==='mj42';
  const [{default:init},r]=await Promise.all([
    table?import('./vendor/mj42/init.js'):import('./vendor/mujoco.js'),
    fetch(new URL(table?'./vendor/mj42/mujoco.bin':'./vendor/mujoco.bin',import.meta.url))
  ]);
  if(!r.ok)throw Error('MuJoCo HTTP '+r.status);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const module=await init({wasmBinary});
  if(module.mj_versionString()!==(table?'4.2.0':'3.15.0'))throw Error('Wrong MuJoCo build');
  return module;
}
function geometries(model,id){
  const shapes=[],meshes={};
  for(let i=0;i<model.ngeom;i++){
    const type=model.geom_type[i];
    if(!type||model.geom_group[i]===3)continue;
    if(id==='cyberdex'&&type===7&&model.geom_group[i]!==1)continue;
    if(id==='wuji'&&model.geom_group[i]===2)continue;
    if((id==='g1walk'||id==='g1-996'||id==='dyno-g1')&&(type!==7||model.geom_group[i]!==2))continue;
    const mesh=model.geom_dataid[i];
    const name=model.geomName?model.geomName(i):mj.mj_id2name(model,mj.mjtObj.mjOBJ_GEOM.value,i)||'';
    let material=model.geom_matid[i],color=material<0?model.geom_rgba.slice(i*4,i*4+4):model.mat_rgba.slice(material*4,material*4+4);
    if(!color[3])continue;
    const body=model.bodyName?model.bodyName(model.geom_bodyid[i]):mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY.value,model.geom_bodyid[i])||'';
    if(type===7&&!meshes[mesh]){
      const va=model.mesh_vertadr[mesh]*3,fa=model.mesh_faceadr[mesh]*3;
      meshes[mesh]={v:Float32Array.from(model.mesh_vert.subarray(va,va+model.mesh_vertnum[mesh]*3)),
        f:Uint32Array.from(model.mesh_face.subarray(fa,fa+model.mesh_facenum[mesh]*3))};
    }
    shapes.push({i,type,name,body,color,mesh,size:model.geom_size.slice(3*i,3*i+3)});
  }
  return {shapes,meshes};
}
function frame(extra={}){
  if(task.observationOnly)return postMessage({...extra,...task.detail(),...runner.state()});
  const {model,data}=task;
  if(task.visual&&extra.reset&&renderModel!==model){
    renderState.delete();renderState=new mj.MjData(model);renderModel=model;
  }
  if(renderState.time!==data.time||extra.reset||task.poseChanged){
    if(task.poseChanged)task.poseChanged=false;
    renderState.qpos.set(data.qpos);
    renderState.time=data.time;
    mj.mj_fwdPosition(model,renderState);
  }
  if(task.renderExtras)task.renderExtras(renderState,extra);
  if(task.flex)extra.flex=Float32Array.from(renderState.flexvert_xpos);
  const pos=Float32Array.from(task.visual?renderState.xpos:renderState.geom_xpos);
  const rot=Float32Array.from(task.visual?renderState.xmat:renderState.geom_xmat);
  const detail=task.getObservation?{observation:task.getObservation(),phaseTick:task.startTick(),pose:task.poseIndex()}:
    task.waveState?{wave:task.waveState()}:{};
  // Planar runners have three root coordinates before the limb hinges.
  if(['cheetah','hopper','walker'].includes(task.camera?.scene))detail.pivots=Float32Array.from(renderState.xanchor.subarray(9));
  postMessage({...extra,...task.detail?.(),...runner.state(),...detail,pos,rot,xy:task.camera?.planar?[renderState.qpos[0],0]:renderState.qpos.slice(0,2)},[pos.buffer,rot.buffer]);
}
async function start({id,zh,seed,fixed,options}){
  const pool=id==='envpool'||options?.scene==='trot';
  const sensor=id==='jepa999'&&options?.fixture==='probe';
  const mod=await import('./'+(id==='sharpa-walk'?'sharpa/walk':id==='sharpa-lift'?'sharpa':id==='myo-reach'?'myo-hand':id==='dex5s-pair'?'baoding':id==='zero-nn-g1'?'g1recover':id==='kori-load'?'pen/load':id==='cbwbt'?'x2':id==='dyno-g1'?'dyno':options?.scene==='drone'?'drone':sensor?'cheng':pool?'envpool':id==='kori-locomotion'?'korimove':tables[id]?.dir||id)+'/index.js?v='+(id==='code2control'?'c2v1':options?.scene==='humanoid'?'cardhum1':options?.scene==='walker'?'walkcpg1':id==='cbwbt'?'x291':id==='myo-reach'?'armm2':id==='jepa-jiufeng'?'swap1':id==='jepa1827'?'look1':id==='golf-robot'?'panda1':id==='pen'?'swivel1':id==='myjepa'?'workcell1':id==='jepa-copula'?'push2':id==='jepa4plus1'?'pz3':'traffic1'));
  mj=id==='myo-reach'||id==='elf3'||id==='r1'||(id==='jepa-copula'&&options?.task==='shuffle')||id==='kori-load'||id==='cbwbt'||options?.scene==='drone'||sensor||(tables[id]&&!tables[id].physics)||id==='wuji'||id==='dexcuber'||id==='sharpa-walk'||id==='sharpa-lift'||id==='sharpa-general'||id==='agendex'||id==='pen'||id==='ball'||id==='g1walk'||id==='g1-996'||(pool&&options?.scene!=='cheetah')?null:await loadPhysics(id);
  task=await mod.load({mj,zh,seed,signal:new AbortController().signal,id,options});
  if(task.mj)mj=task.mj;
  runner=new Runner(task);
  if(task.prime)runner.step();
  if(task.atDecision&&Number.isInteger(options?.trackFrame)){
    while(!runner.done&&!task.atDecision(options.trackFrame))runner.step();
  }
  if(id==='pen'){task.fixPhase(fixed);runner.reset(seed)}
  if(id==='envpool'||id==='ant')runner.reset(seed);
  renderModel=task.model;
  renderState=task.observationOnly?null:mj.renderState??new mj.MjData(renderModel);
  const {lines,raw,source,camera}=task;
  const constants=id==='motion'?{params:task.params}:id==='pen'||id==='kori-load'?{packed:task.packed,weights:task.weights,original:task.original}:{};
  frame({start:true,reset:true,language:task.language,sourceSpec:task.sourceSpec,guide:task.guide,lines,raw,source,camera,...constants,...(task.visual||geometries(task.model,id))});
}
function fail(e){postMessage({error:String(e?.message||e)})}
self.onmessage=({data:m})=>{
  try{
    if(m.action==='start')return start(m).catch(fail);
    if(m.action==='reset'){task.fixPhase?.(m.fixed);task.setDuration?.(m.duration);task.setThumb?.(m.thumb);runner.reset(m.seed);if(task.prime)runner.step()}
    if(m.action==='advance'||m.action==='step')task.drive?.(m.keys??null);
    if(m.action==='compare')return postMessage({comparison:task.compare()});
    if(m.action==='step')runner.step();
    if(m.action==='finish'){while(!runner.done)runner.step()}
    if(m.action==='sample'&&task.sampleIndex){
      const start=task.sampleIndex();
      while(!runner.done&&task.sampleIndex()===start)runner.step();
      return frame({checkpoint:true});
    }
    if(m.action==='checkpoint'&&task.checkpoint){
      runner.reset(m.seed);
      while(!runner.done&&!task.checkpoint(m.target))runner.step();
      return frame({checkpoint:true,reset:true});
    }
    if(m.action==='kick')task.kick?.();
    if(m.action==='advance'){
      if(task.limitAdvance&&m.mode!=='trace'){
        // A single MPC decision already simulates thousands of physics steps.
        // Never queue a burst of decisions to catch up with wall time.
        runner.advance(Math.min(m.seconds,runner.dt/Number(m.mode)),m.mode);
      }else runner.advance(m.seconds,m.mode);
    }
    frame({finished:m.action==='finish',reset:m.action==='reset',resetLines:m.action==='reset'&&(task.fixPhase||task.setThumb)?task.lines:undefined});
  }catch(e){fail(e)}
};
