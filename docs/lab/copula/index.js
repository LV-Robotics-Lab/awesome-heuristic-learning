// INTACT-Zero-HL. Each policy line and score comes from the current trial.
// The six-face experiment has its own controller and evaluator.
import {piper,source,workcell} from './starts.js?v=push1';
import {Trial} from './trial.js?v=pz3';
import {describe} from './notes.js?v=push1';
const degrees=a=>a*180/Math.PI;
const mm=x=>(x*1000).toFixed(2)+' mm';

function camera(task){
  const cube=task==='cube',buds=task==='pods',marker=task==='marker';
  const wide=cube||buds||marker;
  const start=wide?{eye:[.19,-1.72,1.03],target:[0,0,.21]}:{eye:[.11,-.97,1.09],target:[0,.048,.16]};
  const choice=cube?{eye:[.125,-.306,.346],target:[0,0,.163],fit:1.30}:
    marker?{eye:[.02,-.644,.703],target:[0,-.033,.078],fit:1.49}:
    buds?{eye:[.03,-.22,.22],target:[0,0,.03],fit:1.38}:
    {eye:[0,-.385,.64],target:[0,-.031,.02],fit:1.36};
  return {...choice,scene:'copula',start,fov:34};
}

export async function load({mj,zh=false,signal,options={}}){
  if(options.revision==='richard'||options.revision==='richard-base'){
    const richard=await import('./richard/index.js');
    return richard.load({mj,zh,signal,options});
  }
  if(options.task==='shuffle'){
    const solver=await import('../solve/index.js');
    return solver.load({mj,zh,signal,options});
  }
  const t=(en,cn)=>zh?cn:en;
  const [scene,original,arms]=await Promise.all([
    workcell(options,signal),source(options.revision??'center',signal),piper(signal)
  ]);
  signal?.throwIfAborted();
  return createTask(mj,t,scene,original,arms,describe(scene,t));
}

export function createTask(mj,t,scene,original,arms,ui){
  const {task,goals,bases,seed,revision,shifts,split}=scene;
  const trial=new Trial(mj,scene,ui);
  const {model,data}=trial;
  // Reserve a separate world before the user can suspend inside a policy step.
  // Comparing revisions leaves the live command queue and observations intact.
  const comparison=(trial.cube||scene.force)&&!scene.agent?new Trial(mj,scene,ui):null;

  function compare(){
    if(!comparison)throw Error('Unsupported comparison');
    const variants=scene.force?[false,true].map(flip=>{
      const kick=scene.kick.slice();
      if(scene.flip!==flip)kick[5]*=-1;
      return {flip,kick};
    }):['fixed','measured','center'].map(revision=>({revision}));
    return variants.map(change=>{
      comparison.scene={...scene,...change};
      comparison.ui=describe(comparison.scene,t);
      comparison.reset();
      while(!comparison.result){
        for(const _ of comparison.tick()){/* The same physics and checks, without drawing. */}
      }
      return {...(scene.force?{flip:change.flip}:{revision:change.revision}),...comparison.result};
    });
  }

  function readout(){
    const {result:r,cube,marker,bud}=trial;
    const error=[t('Error','偏差'),mm(trial.maxError())];
    const check=r?[t('Result','判分'),r.passed?t('Pass','通过'):t('Fail','失败')]:
      [t('Settled','静置'),trial.stable+' / 175'];
    if(cube)return [[t('Turn','转角'),degrees(data.qpos.at(-1)-model.qpos0.at(-1)).toFixed(1)+'°'],error,
      r?check:[t('Dual grip','双爪'),trial.turnSteps+' / 540']];
    if(marker)return [error,[t('Inserted','入杯'),trial.insertion.filter(i=>i!==null).length+' / 2'],check];
    if(scene.hinged)return [error,[t('Lid gap','合盖偏差'),degrees(Math.abs(1.94-data.qpos.at(-1))).toFixed(1)+'°'],check];
    if(bud)return [error,r?.yaw_error_deg!=null?[t('Yaw error','偏航误差'),r.yaw_error_deg.toFixed(3)+'°']:
      [t('Lift','抬起'),mm(trial.maxlift[0])],check];
    const aligned=trial.rotations().filter((R,i)=>R[0]>=.998&&R[8]>=.998&&
      Math.hypot(...goals[i].slice(0,3).map((x,j)=>x-data.xpos[3*(19+i)+j]))<=.006).length;
    const extra=trial.perturb?[t('Push','推移'),trial.record.push_mm==null?'—':trial.record.push_mm.toFixed(1)+' mm']:error;
    return [[t('Placed','归位'),aligned+' / '+goals.length],extra,check];
  }
  function detail(){
    const {agent,step,mask,stable,result}=trial;
    return {...agent.detail?.(),...(scene.hinged?{lidContact:trial.lidContact,lid:data.qpos.at(-1)}:{}),phase:agent.phase,item:agent.i,remaining:agent.n,piperStep:step,
      push:trial.forceTarget(),mask:mask.slice(),stable,score:result,
      impulse:trial.kickTime!=null&&step-trial.kickTime<=180?{
        origin:trial.before,vector:scene.kick.slice(4),age:step-trial.kickTime
      }:null,
      picked:trial.contacts.slice(),pushStep:trial.kickTime,recovered:trial.recovered};
  }
  return {model,data,dt:.002,guide:ui.guide,lines:ui.lines,...original,camera:camera(task),
    language:'Python',visual:{shapes:[],meshes:{},copula:{arms,task,goals,bases,seed,revision,shifts,split,letters:scene.letters,hinged:scene.hinged,bodies:model.nbody}},
    tick:()=>trial.tick(),reset:()=>trial.reset(),readout,detail,compare,verdict:()=>trial.result,
    checkpoint:trial.perturb?()=>trial.kickTime!=null:undefined,
    destroy(){comparison?.destroy();trial.destroy()}};
}
