import {nested} from '../calls.js';
import {World,getRuntime,scenarios,download} from './world.js';
import {evaluate} from './gao.js';
import {paired,pairs,probe,resetProbe} from './tang.js';
import {rig} from './rig.js';
import {gaoGuide,tangGuide} from './guide.js';
import {settings,source} from './settings.js';

function camera(task,tang){
  if(tang)return {eye:[.22,-.92,.69],target:[0,0,.158],fov:36,fit:1.3};
  const broad={eye:[.035,-.515,.79],target:[0,0,.064],fov:38,fit:1.42};
  const zoom={
    marker:{eye:[.06,-.5,.37],target:[0,.027,.091],fov:41,fit:1.33},
    cube:{eye:[.23,-.343,.281],target:[0,0,.071],fov:40,fit:1.29},
    airpods:{eye:[.201,-.432,.33],target:[.024,.008,.063],fov:39,fit:1.32}
  }[task];
  if(!zoom)return broad;
  return {...zoom,start:{eye:broad.eye,target:broad.target,duration:1.12}};
}
const mm=x=>x.toFixed(2)+' mm',deg=x=>x.toFixed(2)+'°';
function gaoReadout(s,t){
  const r=s.result||s.score(),label=s.result?[t('Result','判分'),r.ok?t('Pass','通过'):t('Fail','未通过')]:[t('RGB reads','读图'),s.reads];
  if(s.task==='cube')return [[t('Turn','转层'),deg(s.joint('turn')*180/Math.PI)],[t('Both held','双爪夹持过'),s.turned?'✓':'–'],label];
  if(s.task==='tracking')return [[t('Max gap','最大误差'),mm(r.mm)],[t('Checks','恢复检查'),s.returns.length+' / 4'],label];
  return [[t('Max gap','最大误差'),mm(r.mm)],[s.task==='airpods'?t('Lid','开角'):s.task==='marker'?t('Tilt','倾角'):t('Angle','角度'),deg(r.deg)],label];
}
function tangReadout(s,t){
  const r=s.result;
  if(r)return [[t('Shift','目标移动'),'10 mm'],[t('Residual','残差'),mm(r.mm)],
    [t('Tracking','跟随'),r.ok?t('Yes','跟上'):t('No','偏离')]];
  return [[t('Input','输入'),s.name],[t('Queued','队列'),s.left],[t('Tool height','末端高度'),s.tip?mm(s.tip[2]):'—']];
}
export async function load({id,zh,signal,options,read=download(signal),runtime}){
  const {task,index}=options||settings(new URLSearchParams(),id);
  const t=(a,b)=>zh?b:a,tang=id==='jepa4868';
  const {lines,guide,mark}=(tang?tangGuide:gaoGuide)(task,t);
  let s,scene;
  if(tang){
    s=probe(task,(await pairs(read,task))[index]);
    scene=rig(s);
  }else{
    const [rt,cases]=await Promise.all([runtime||getRuntime(read),scenarios(read,task)]);
    s=new World(rt,cases(index));
    scene={mj:s.mj,data:s.data,model:s.spec,visual:s.visual};
  }
  const start=()=>nested(tang?'pair':'trial',(tang?paired:evaluate)(s,mark));
  let it=start(),oldHead=null,oldWrist=null;
  return {...scene,lines,guide,language:'Python',source:source(id),sourceSpec:{id},
    dt:tang?.016:.02,camera:camera(task,tang),
    lineDelay(){
      // Hold at real planning operations for readability. Movement itself
      // resumes at the task cadence. No extra observations or solver steps.
      if(tang)return s.plan?.045:0;
      return !s.clock?.085:0;
    },
    time(){return tang?s.name+' · #'+s.clock:(s.clock/50).toFixed(2)+' s'},
    readout(){return (tang?tangReadout:gaoReadout)(s,t)},
    reset(){
      it.return?.();
      if(tang)resetProbe(s);else s.reset();
      it=start();oldHead=oldWrist=null;
    },
    *tick(){
      for(;;){
        const step=it.next();
        if(step.done)return true;
        yield step.value;
        if(step.value.boundary)return step.value.final;
      }
    },
    detail(){
      const head=tang?s.head:s.pixels;
      const event={number:s.reads,at:s.at,step:s.clock,seed:s.seed,part:s.name,
        delta:s.delta,pressure:s.pressure||0,cancelled:s.cancelled,score:s.result};
      if(head&&oldHead!==head){event.rgb=head;oldHead=head;if(!tang)event.corrected=s.corrected}
      if(s.wrist&&oldWrist!==s.wrist){event.wrist=s.wrist;oldWrist=s.wrist}
      if(!s.wrist)oldWrist=null;
      return {five:event};
    }
  };
}
