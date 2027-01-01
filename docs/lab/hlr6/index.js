// The arena uses Copula's original scoring rules and its own MuJoCo model.
// It can send a requested camera image. All numerical planning and decision
// branches run in the Python from the checked ZIP, with a second model.
import {createTask} from '../copula/index.js';
import {piper} from '../copula/starts.js';
import {engine} from './runtime.js';
import {settings,scene} from './trials.js';
import {agent} from './session.js';
import {outline} from './guide.js';

function dwell(n,s,key,d){
  if(n===159)return .38;
  if(n===238)return .4;
  if(n===188)return s.images.length===1?.095:.045;
  if(n===200)return s.images.length===1?.12:.042;
  if(n===216)return .22;
  if(n===232)return .065;
  if(n===234)return .27;
  if(n===267)return .78;
  if(n===113&&s.approach?.repeat)return .44;
  if(n===93&&s.outside)return .41;
  if(n===263||n===269)return .2;
  if(n===260)return .000065;
  if(n===key.push+1&&d.pushStep===d.piperStep)return .58;
  if(n===key.physics+1)return d?.push ? .012 : .002;
  return 0;
}

export function simulation(mj,t,run,spec,arms,hooks){
  const {raw,source}=run,ui=outline(spec,raw,t),keys=ui.keys;
  let policy;
  spec.agent=(scene,keys,m,d)=>(policy=agent(run,scene,m,d,hooks));
  const base=createTask(mj,t,spec,{raw,source},arms,ui);
  const total=5000+3600*spec.goals.length;
  let upstream=null,line=0,lastView=null,lastMask=null,lastFit=null;
  let reason='';
  const physics=keys.physics+1;
  const push=keys.push+1;
  const letters=spec.index<2;
  const {data}=base;
  // Frame the full mechanism at home, then bring the handoff into view.
  // These positions only affect the orbit camera, never the policy views.
  base.camera.start=letters?{eye:[.105,-1.22,1.05],target:[0,.03,.35]}:
    {eye:[.12,-1.82,1.03],target:[0,0,.32]};
  if(letters)Object.assign(base.camera,{eye:[.016,-.367,.778],target:[0,.015,.1]});

  // A single camera exchange can itself run many thousands of private
  // integration steps. Split the inspection history into bounded chunks;
  // the underlying evaluator generator is never resumed twice per event.
  function* tick(){
    upstream??=base.tick();
    for(let budget=0;budget<48;budget++){
      const e=upstream.next();
      if(e.done){upstream=null;return e.value}
      line=e.value.line+1;
      if(!ui.lines[line-1])throw Error('Unknown R6 statement '+line);
      let d;
      if((line===physics&&spec.task==='disturb')||line===push||(line===keys.contact+1&&!reason)){
        d=base.detail();
        if(line===push&&d.pushStep===d.piperStep)reason='push';
        if(line===keys.contact+1&&!reason){
          if(spec.task==='marker'&&policy.i===0&&d.picked[0]>=200&&!(d.mask[0]&15))reason='release';
          if(spec.task==='cube'&&policy.phase==='turn'&&d.mask[0]===3&&d.mask[1]===12)reason='turn';
          if(spec.task==='pods'&&d.picked[0]>=200){
            const [x,y,z]=spec.goals[0],a=data.xpos;
            if(Math.hypot(a[57]-x,a[58]-y,a[59]-z)<.045)reason='slot';
          }
          if(spec.task==='jepa'&&d.picked[0]>=200&&data.xpos[3*19+2]>.057)reason='lift';
        }
      }
      const hold=dwell(line,policy,keys,d);
      yield {...e.value,hold};
      if(hold>=.1)return false;
    }
    return false;
  }
  function reset(){
    upstream?.return?.();upstream=null;
    reason='';line=0;
    lastView=lastMask=lastFit=null;
    base.reset();
  }
  function detail(){
    const d=base.detail(),s=policy,look=s.look;
    const arrived=!!look&&lastView!==look;
    const mask=lastMask!==s.maskImage,fit=lastFit!==s.inside;
    lastMask=s.maskImage;lastView=look;lastFit=s.inside;
    const k=s.predicted,arena=d.piperStep;
    // Distinguish real movement, a predictor update and a camera exchange.
    // Neither the state of the spectator camera nor these readings feed back.
    const live=line===physics||line===push||line>=keys.write+1||
      (line>=161&&line<=164)||(!line&&arena===0);
    const mode=d.score?'end':line===keys.hold+1?'settle':!line?'ready':live?'arena':
      (line>=157&&line<=255||line===266||line===267)?'vision':'model';
    const [a,b,c]=s.sample?.readings||[];
    const p={
      seed:spec.seed,task:spec.task,group:spec.group,extra:spec.extra,sight:spec.sight,
      shifted:spec.shifted,regular:spec.split!=='comparison',letters,reason,
      threshold:spec.revision==='r6b'?12:3,comparisons:s.comparisons,regrasp:s.regrasp,
      line,mode,arena,model:k,maximum:total,packet:s.batches.length,queued:s.n,
      samples:run.camera.samples,plan:s.move,subject:s.item,adjustments:s.adjustments||0,
      sceneClass:s.sceneClass,features:s.features,regions:s.regions,
      views:s.images,view:look?.view,stamp:look?.tick,stale:look?.frozen,
      origin:look?.frozen?(spec.sight==='stale'?1:s.images.length-1):s.images.length,
      rgb:arrived?look.rgb:null,fresh:arrived?look.fresh:null,
      mask:mask?s.maskImage:null,render:fit?s.inside:null,privateFrames:s.local,
      component:s.component,area:s.area,estimates:s.estimates,blur:s.blur,delta:s.delta,
      comparison:s.compare,correction:s.corrections.at(-1),corrections:s.corrections.length,
      retry:s.approach,replans:s.replans.length,solution:s.solution,
      impulse:d.pushStep===null?null:{i:spec.kick[2],placed:spec.kick[0],age:arena-d.pushStep,
        force:[...data.xfrc_applied.slice(6*(19+spec.kick[2]),6*(19+spec.kick[2])+2)]},
      joints:data.qpos.slice(0,16),targets:data.ctrl.slice(0,14),
      private:run.world.active?.d.qpos.slice(0,16),commands:run.world.active?.d.ctrl.slice(0,14),
      packets:s.batches,fixes:s.corrections,
      turn:d.score?.dual_steps,
      item:d.item,phase:d.phase,picked:d.picked,maskBits:d.mask,stable:d.stable,
      verdict:d.score?ui.verdict(d.score):null,
      active:line===s.sample?.line?[a,b,c]:null,
    };
    return {...d,hlr6:p};
  }
  return {...base,tick,reset,detail,paceByEvent:true,
    sampleIndex:()=>policy.images.length,
    checkpoint:()=>!!reason,
    // A check ID selects a particular frame and letter in the loop on
    // L266. Both versions stop on the test even when no update follows.
    atDecision:target=>target>=100?line===266&&100+4*policy.images.length+policy.compare.id===target:
      target===10?line===111&&!!policy.regrasp:
      target<0?policy.corrections.length>=-target:
      target===0?!!reason:target===1?policy.corrections.length>0:
      policy.images.length>=target-1,
    destroy(){upstream?.return?.();base.destroy();run.dispose()}
  };
}

export async function load({mj,signal,zh=false,options=settings(new URLSearchParams())}){
  const t=(en,cn)=>zh?cn:en;
  const [run,arms]=await Promise.all([engine(mj,signal,options.revision),piper(signal)]);
  try{
    signal?.throwIfAborted();
    return simulation(mj,t,run,scene(run,options),arms);
  }catch(error){
    run.dispose();
    throw error;
  }
}
