// Browser loop for dynamic_grasping/episode.py and Scene.step. The original
// Python controller runs unchanged. A deck contains no poses or actions.
import {invoke} from '../calls.js';
import {alignmentValue} from './controls.js';

export function decodeDeck(bytes,kind,index){
  let at=0;
  function take(n){
    const block=bytes.slice(at,at+n);
    if(block.length!==n)throw Error('Incomplete dynamic scene');
    at+=n;
    return block.buffer;
  }
  const size=new DataView(take(4)).getUint32(0,true);
  const meta=JSON.parse(new TextDecoder().decode(take(size)));
  if(meta.index!==index||meta.kind!==kind||meta.seed!==202612200+index||
     !!meta.drive!==(kind==='belt'))throw Error('Unexpected support');
  const environment=new Float32Array(take(32768*12));
  const v=new Float32Array(take(meta.nverts*12)),f=new Uint16Array(take(meta.nfaces*6));
  if(at!==bytes.length||!environment.every(Number.isFinite))throw Error('Invalid support');
  return {meta,environment,shape:{v,f,i:meta.drive?.body??0,body:kind,color:kind==='belt'?'#35615F':'#52787D'}};
}

export function startMotion({common,scenes,api,force,contact,warningCount,started,kind,seed,zh}){
  const {meta:base,mj}=common;
  const {nu,rate,steps,substeps,threshold_samples:goal}=base;
  const q=new Float64Array(nu);
  const decks=Object.fromEntries([...scenes].map(([index,{support:s}])=>[index,
    {layout:s.meta.layout,shape:s.shape,environment:s.environment,seed:s.meta.seed}]));
  let t,count,best,z0,current,latest,control,model,data,meta,cloudTick,cloudPose,verdict,
    ready,waited,timeout,travel,scan,checks;

  function reset(index){
    current=scenes.has(index)?index:20000;
    const scene=scenes.get(current);
    ({model,data}=scene);
    meta=scene.support.meta;
    api.reset(current);
    mj.mj_resetData(model,data);
    for(let j=0;j<nu;j++)data.qpos[meta.addr[j]]=data.ctrl[j]=base.home[j]??0;
    mj.mj_forward(model,data);
    // episode.run saves the height at release, before any settling in the bowl.
    z0=data.xpos[3*meta.target+2];
    t=count=best=waited=travel=checks=0;
    ready=timeout=false;
    latest=control=cloudPose=verdict=scan=null;
    cloudTick=-1;
  }
  reset(seed);

  function observe(){
    const k=meta.target;
    const pos=data.xpos.slice(3*k,3*k+3),rot=data.xmat.slice(9*k,9*k+9);
    const first=invoke('world_object',()=>api.project(rot,pos));
    cloudPose={pos,rot};
    cloudTick=ready?t:-1;
    control=null;
    return '8192 × 3 · z[0] '+(1000*first).toFixed(2)+' mm';
  }

  function advance(u){
    if(u)invoke('ctrl.set',()=>data.ctrl.set(u));
    const b=meta.drive;
    for(let n=0;n<substeps;n++){
      if(b){
        // The homogeneous slab stays in place, but its sliding joint has
        // surface velocity. The display integrates only measured travel.
        data.qpos[b.q]=0;
        data.qvel[b.v]=meta.layout.speed;
      }
      invoke('mj_step',()=>mj.mj_step(model,data));
      if(b)travel+=data.qpos[b.q];
    }
    if(b)data.qpos[b.q]=0;
    invoke('mj_forward',()=>mj.mj_forward(model,data));
  }

  function* tick(){
    if(verdict!==null)return true;
    if(!ready){
      if(waited%4===0){
        yield {line:0,value:invoke('Scene.object_xyz',observe)};
        ready=invoke('Dynamic.ready',()=>api.ready());
        control=JSON.parse(api.status());
        checks++;
        scan={ready,control,sec:data.time,pos:[...cloudPose.pos],rot:[...cloudPose.rot]};
        yield {line:1,value:'#'+checks+' · '+(ready?'True':'False')};
      }
      if(!ready){
        if(waited>=10*rate){
          if(warningCount(data))throw Error('MuJoCo solver while waiting');
          timeout=true;verdict=false;
          yield {line:12,value:'10 s'};
          return true;
        }
        invoke('Scene.step',()=>advance());
        waited++;
        yield {line:2,value:(waited/rate).toFixed(3)+' s'};
        return false;
      }
    }
    // The evaluator requests a fresh observation for t = 0 even when the
    // preceding ready() call inspected the very same physical pose.
    yield {line:3,value:invoke('Scene.object_xyz',observe)};
    for(let j=0;j<nu;j++)q[j]=data.qpos[meta.addr[j]];
    yield {line:4,value:'19 · q[0] '+q[0].toFixed(4)+' rad'};
    const u=invoke('Dynamic.step',()=>Float64Array.from(api.evaluate(t,q)));
    if(u.length!==nu||!u.every(Number.isFinite))throw Error('Invalid dynamic command');
    control=JSON.parse(api.status(t));
    let label=zh?'观测':'observing';
    if(control.offset){
      const [x,y,z]=control.offset;
      label=control.stop==='velocity'?(control.speed*1000).toFixed(2)+' mm/s':
        control.stop==='register'?(zh?'对齐 ':'fit ')+alignmentValue(control,zh):
        (zh?'修正 ':'offset ')+(Math.hypot(x,y,z)*1000).toFixed(2)+' mm';
    }
    yield {line:5,value:'t '+t+' · '+label};
    const {pos,rot}=cloudPose,lift=pos[2]-z0;
    yield {line:6,value:(lift*1000).toFixed(2)+' mm'};
    // The dynamic evaluator tests actual hand contact even below 100 mm.
    const touch=invoke('_touching',()=>contact(mj,model,data,meta,force));
    yield {line:7,value:touch?'True':'False'};
    count=invoke('consecutive',()=>api.consecutive(count,lift,touch));
    yield {line:8,value:count+' / '+goal};
    best=invoke('max',()=>Math.max(best,count));
    latest={t,sec:data.time,pos:[...pos],rot:[...rot],lift_m:lift,touch,count,
      q:[...q],u:[...u],control};
    yield {line:9,value:best+' / '+goal};
    if(t<steps){
      invoke('Scene.step',()=>advance(u));
      t++;
      yield {line:10,value:t+' / '+steps};
      return false;
    }
    if(warningCount(data)||Math.abs(data.time-(waited+steps)/rate)>1e-5)
      throw Error('MuJoCo solver or duration');
    verdict=best>=goal;
    yield {line:11,value:verdict?'True':'False'};
    return true;
  }
  return {
    ...common,tick,reset,kind,decks,
    get model(){return model},get data(){return data},get frame(){return latest},
    get scan(){return scan},get index(){return current},get best(){return best},get z0(){return z0},
    get verdict(){return verdict},get cloudPose(){return cloudPose},
    get control(){return control},get cloudTick(){return cloudTick},
    get motion(){return {ready,checks,waited,travel,timeout,count}},
    cloud:()=>cloudPose?Float32Array.from(api.current_cloud()):null,
    result(){
      if(verdict===null)throw Error('Rollout incomplete');
      return {best,success:verdict,waited,timeout,elapsed:(performance.now()-started)/1e3,
        report:JSON.parse(api.report()),warnings:warningCount(data)};
    }
  };
}
