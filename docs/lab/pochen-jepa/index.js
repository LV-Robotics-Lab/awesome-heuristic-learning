import {nested} from '../calls.js';
import {bench,program} from './environment.js';
import {trial,pathname} from './loop.js';
import {num,reading,outline} from './guide.js';
import {readout,status} from './status.js';
import {settings} from './trials.js';

const original='https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs';
const names=['head','wrist0','wrist1'];
const pair=(a,b)=>'L '+num(a)+' · R '+num(b);
const handCommands=new Set([451,455,456,462,465,501,503,506,533,559,604,630,644,646,710,757,773]);
const decisions=new Set([360,363,377,379,384,387,434,483,533,554,559,575,604,624,630,682,697,735,750]);

function inspect(kind,run,t){
  const d=run.sim.data,s=run.scene;
  const {lastLine:line,request,action,values,mask,stroke,look}=run.info();
  switch(kind){
    case 'probe':
      if(line===133)return mask.count+' px · ['+mask.x0+','+mask.x1+') × ['+mask.y0+','+mask.y1+')';
      return reading(line,values)||pathname(run.info().callPath);
    case 'request':return names[request];
    case 'see':return '#'+look.serial+' · '+names[look.camera]+' · '+
      (look.origin==='gray'?t('gray 128','纯灰 128'):(look.origin==='stale'?t('cached ','缓存 '):'')+(look.at*.002).toFixed(3)+' s');
    case 'action':return 'q₁ · '+pair(action[0],action[7])+' rad';
    case 'ctrl':return pair(d.ctrl[6]*1000,d.ctrl[13]*1000)+' mm';
    case 'carry':return stroke[0]+' · '+stroke[1].toFixed(1)+', '+stroke[2].toFixed(1)+' mm';
    case 'step':return d.time.toFixed(3)+' s';
    case 'sample':return Object.values(s.lift).map(z=>z.toFixed(1)).join(' · ')+' mm';
    case 'shift':return s.meta.shift.block+' · '+s.shifts.length+'/2';
    case 'stop':return s.steps+' × 2 ms';
    case 'score':return s.verdict.success?'True':'False';
    case 'timeout':return t('Limit exceeded','超过上限');
  }
}

// The simulator clock advances only in Scene.step(). Pause the display
// briefly on fresh images, class decisions and meaningful physical changes.
function delay(kind,line,captures){
  if(kind==='see')return .22;
  if(kind==='probe'){
    if(line===115)return captures===1?.16:.012;
    if(line===133)return captures===1?.32:.15;
    if(line===554||line===559)return .32;
    if([360,363,377,379,384,387,434,456,604,773].includes(line))return .22;
    if(decisions.has(line))return .105;
    if(handCommands.has(line))return .088;
    if(line===249||line===196)return .028;
    if(line===251||line===252||line===255)return .00026;
  }
  if(kind==='action'||kind==='ctrl')return line===264?.0006:.0004;
  if(kind==='step')return line===264?.0008:.00042;
  return 0;
}

function reached(task,s,op,n,v,checks){
  switch(task){
    case 'airpods_insertion':return op==='probe'&&n===456;
    case 'cube_turn':return s.dual;
    case 'marker_insertion':return op==='probe'&&n===773&&v[2]===28&&v[1]===145;
    case 'jepa':return op==='probe'&&n===554&&(v[0]>140||checks>=2);
    case 'jepa_perturbation':return op==='carry'&&s.shifts.length===2&&s.hand&&
      s.steps-s.hand.start>=225;
  }
  return false;
}
// Spectator-only anchor, expressed in metres. A close-up changes the orbit
// target at a chosen instant. The three policy cameras stay in the worker.
function subject(s){
  const task=s.meta.task;
  const k=task==='cube_turn'?'cube':task==='airpods_insertion'?'bud':
    task==='marker_insertion'?'cup':s.hand?.n;
  if(!k)return [0,-.008,.03];
  const z=k==='cup'?89:s.z(k);
  return [s.x(k)/1000,s.y(k)/1000,z/1000];
}
// Diagnostic overlay only. Rust returns the exact count from the short-
// circuited test at line 554. Recompute the corresponding pixels from
// those two actual head images to show where the change occurred.
function changedPixels(before,after,count){
  if(!before||!after)return null;
  const mask=new Uint8Array(76800);
  let found=0;
  for(let i=0,k=0;i<mask.length;i++,k+=3){
    const rgb=Math.abs(after[k]-before[k])+Math.abs(after[k+1]-before[k+1])+Math.abs(after[k+2]-before[k+2]);
    if(rgb>55){mask[i]=7;found++}
  }
  if(found!==count)return null;
  return {mask,count,x0:0,x1:320,y0:0,y1:240,delta:true};
}
function* once(entry){yield entry}

export async function load({mj,options=settings(new URLSearchParams()),signal,zh=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const {task,layout}=options;
  const code=await program(signal),work=await bench(mj,task,code,signal);
  const run=trial(work,layout,{sight:options.sight});
  const {sim}=work,d=sim.data,raw=code.source;
  const {indices,lines,guide}=outline(task,raw,t,run.sight);
  // Spectator-only targets. Never drawn in the RGB camera or MuJoCo model.
  const letters=task==='jepa'||task==='jepa_perturbation';
  const letterGoals=letters?[0,1,2,3].map(i=>[(90*i-135)/1000,-.075]):null;
  const shapes=sim.visual.shapes.filter(o=>!o.name.startsWith('wall_'));
  let fresh=null,lastMask=null,seen=[],checkpoint=false,phase=0;
  let before=null,head=null,change=null,checks=0;
  function* tick(){
    seen=[];
    for(const op of run.tick()){
      const {callPath,lastLine:n,values}=run.info();
      if(op==='see'){
        if(run.look.camera===0){before=head;head=run.look.frame}
        change=null;
      }else if(op==='probe'&&n===554){
        checks++;
        change=changedPixels(before,head,values[0]);
      }else if(op==='probe'&&n===133)change=null;
      const rust=op==='request'||op==='probe'||op==='action'||(op==='stop'&&n);
      if(rust){
        seen.push(n);
        if(n>350&&n!==390)phase=n;
      }
      const line=rust?n-1:indices[op];
      if(!lines[line])throw Error('Unexpected '+op+' stop on Rust line '+n);
      const e={line,value:inspect(op,run,t),hold:delay(op,n,run.scene.samples.length)};
      checkpoint=Boolean(reached(task,run.scene,op,n,values,checks));
      if(rust)yield* nested('Rust › '+pathname(callPath),once(e));
      else yield e;
    }
    return !!run.scene.verdict;
  }
  function detail(){
    const s=run.scene,x=run.info(),look=x.look,mask=change||x.mask;
    const received=look&&look!==fresh,analyzed=mask&&mask!==lastMask;
    fresh=look;lastMask=mask;
    let delta=null;
    if(s.hand?.grab){
      const n=s.hand.n,j=sim.model.body_jntadr[s.id[n]],q=sim.model.jnt_qposadr[j];
      const [x,y]=s.hand.grab.map(v=>v/1000);
      const age=s.hand.placed?Math.max(0,Math.round(((s.steps-s.hand.start)*.002-.3-s.hand.duration)*110)):0;
      delta=[x,y,d.qpos[q]-x,d.qpos[q+1]-y,age];
    }
    return {act:{delta},pochen:{
      line:x.lastLine,kind:x.stepEvent,stack:x.callPath,seen,phase,step:s.steps,frames:s.frames,focus:subject(s),
      origin:look?.origin,seed:sim.meta.seed,status:status(run,t),image:look?.serial??0,which:look?.camera,at:look?.at,
      pixels:received?look.frame:null,mask:analyzed?mask:null,
      measured:d.qpos.slice(0,16),targets:(x.stepEvent==='action'?x.action:d.ctrl).slice(0,14),
      fingers:[d.qpos[6],d.ctrl[6],d.qpos[14],d.ctrl[13]].map(q=>q*1000),
      changed:x.detected,shifts:s.shifts.length,verdict:s.verdict,
      calls:run.policy.calls()
    }};
  }
  return {mj:sim.renderer,model:sim.model,data:d,visual:{shapes,meshes:sim.visual.meshes},
    camera:{eye:[.10,-.90,.975],target:[0,-.09,.10],fit:1.06,fov:40,letterGoals},dt:.002,
    source:original,raw,language:'Rust',guide,lines,indices,paceByEvent:true,tick,detail,
    reset(){run.reset();seen=[];checks=0;before=head=change=fresh=lastMask=null;phase=0;checkpoint=false},
    readout:()=>readout(run.scene,t,run.sight),result:()=>run.scene.verdict,
    sampleIndex:()=>run.scene.samples.length,checkpoint:()=>checkpoint,
    dispose:()=>work.dispose()};
}
