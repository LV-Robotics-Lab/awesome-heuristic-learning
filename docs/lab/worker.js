import {Runner} from './runner.js';

let runner, task, mj, renderState;
async function loadPhysics(id){
  const table=id==='fivedemos';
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
    if(id==='g1walk'&&(type!==7||model.geom_group[i]!==2))continue;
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
  const {model,data}=task;
  if(renderState.time!==data.time||extra.reset){
    renderState.qpos.set(data.qpos);
    renderState.time=data.time;
    mj.mj_fwdPosition(model,renderState);
  }
  const pos=Float32Array.from(renderState.geom_xpos),rot=Float32Array.from(renderState.geom_xmat);
  const detail=task.getObservation?{observation:task.getObservation(),phaseTick:task.startTick(),pose:task.poseIndex()}:
    task.waveState?{wave:task.waveState()}:{};
  // Planar runners have three root coordinates before the limb hinges.
  if(['cheetah','hopper','walker'].includes(task.camera?.scene))detail.pivots=Float32Array.from(renderState.xanchor.subarray(9));
  postMessage({...extra,...task.detail?.(),...runner.state(),...detail,pos,rot,xy:task.camera?.planar?[renderState.qpos[0],0]:renderState.qpos.slice(0,2)},[pos.buffer,rot.buffer]);
}
async function start({id,zh,seed,fixed,options}){
  const pool=id==='envpool'||options?.scene==='trot';
  const mod=await import('./'+(pool?'envpool':id)+'/index.js?v='+(id==='fivedemos'?'layouts':id==='ball'?'joint5':'dex'));
  mj=id==='pen'||id==='ball'||id==='g1walk'||(pool&&options?.scene!=='cheetah')?null:await loadPhysics(id);
  task=await mod.load({mj,zh,signal:new AbortController().signal,id,options});
  if(task.mj)mj=task.mj;
  runner=new Runner(task);
  if(id==='pen'){task.fixPhase(fixed);runner.reset(seed)}
  if(id==='envpool'||id==='ant')runner.reset(seed);
  renderState=mj.renderState??new mj.MjData(task.model);
  const {lines,raw,source,camera}=task;
  const constants=id==='pen'?{packed:task.packed,weights:task.weights,original:task.original}:{};
  frame({start:true,reset:true,sourceSpec:task.sourceSpec,guide:task.guide,lines,raw,source,camera,...constants,...geometries(task.model,id)});
}
function fail(e){postMessage({error:String(e?.message||e)})}
self.onmessage=({data:m})=>{
  try{
    if(m.action==='start')return start(m).catch(fail);
    if(m.action==='reset'){task.fixPhase?.(m.fixed);task.setDuration?.(m.duration);task.setThumb?.(m.thumb);runner.reset(m.seed)}
    if(m.action==='advance'||m.action==='step')task.drive?.(m.keys??null);
    if(m.action==='compare')return postMessage({comparison:task.compare()});
    if(m.action==='step')task.stepAction?task.stepAction(runner):runner.step();
    if(m.action==='finish'){while(!runner.done)runner.step()}
    if(m.action==='kick')task.kick?.();
    if(m.action==='advance'){
      if(task.stepAction&&m.mode==='trace'){
        runner.dwell+=m.seconds;
        if(runner.dwell>=.7){runner.dwell=0;task.stepAction(runner)}
      }else if(task.limitAdvance&&m.mode!=='trace'){
        // A single MPC decision already simulates thousands of physics steps.
        // Never queue a burst of decisions to catch up with wall time.
        runner.advance(Math.min(m.seconds,runner.dt/Number(m.mode)),m.mode);
      }else runner.advance(m.seconds,m.mode);
    }
    frame({finished:m.action==='finish',reset:m.action==='reset',trace:m.action==='reset'&&(task.fixPhase||task.setThumb)?task.lines:undefined});
  }catch(e){fail(e)}
};
