import {nested} from '../calls.js';
import {create,download,cameraModule,layouts} from './scene.js?v=workcell1';
import {Trial,evaluate} from './trial.js?v=workcell1';
import {guide} from './guide.js?v=workcell1';
import {settings,source} from './settings.js';

function camera(task){
  const overview={eye:[.075,-.465,1.492],target:[0,-.085,.154],fov:41,fit:1.24};
  const close={
    marker:{eye:[.58,.025,.656],target:[0,-.03,.10],fov:42},
    cube:{eye:[.358,.305,.370],target:[0,-.053,.091],fov:43},
    buds:{eye:[-.24,.49,.48],target:[0,-.018,.048],fov:43}
  }[task];
  if(!close)return overview;
  const wide={marker:[1.2,.083,.906],cube:[.854,.89,.813],buds:[-.508,1.105,.813]}[task];
  return {...close,fit:1.3,start:{eye:wide,target:[0,-.138,.155],duration:1.65}};
}
function stats(s,t){
  const mm=x=>(1000*x).toFixed(2)+' mm';
  const deg=x=>(x*180/Math.PI).toFixed(2)+'°';
  const lift=[t('Lifted','已抬升'),s.lifts.size+' / '+s.items.length];
  if(s.result)return [[t('Worst gap','最大偏差'),mm(s.worst[0])],
    s.buds||s.cube?[t('Hinge error','铰链误差'),deg(s.worst[3])]:[t('Angle error','朝向误差'),deg(s.worst[1])],
    [t('Result','判分'),s.result.ok?t('Pass','通过'):t('Fail','未通过')]];
  const reads=[t('RGB reads','读图'),s.shots.length];
  if(s.task==='push')return [lift,[t('Pushes','已推移'),s.hits.length+' / 2'],[t('Rescans','重新定位'),s.retries]];
  if(s.cube)return [lift,[t('Turn','转角'),deg(s.data.qpos.at(-1))],[t('Dual hold','双臂共持'),deg(s.turn)]];
  if(s.buds)return [lift,[t('Hinge','盒盖角度'),deg(s.data.qpos.at(-1))],[t('Lid contact','触碰盒盖'),s.touched?'✓':'–']];
  return [lift,reads,[t('Motor step','电机更新'),s.clock]];
}
export async function load({mj,zh=false,options=settings(new URLSearchParams()),signal,read=download(signal),module,edition={}}){
  const {task,index}=options;
  const t=(a,b)=>zh?b:a;
  const [layout,sensor]=await Promise.all([layouts(read,task,edition.starts),module||cameraModule(read)]);
  const world=create(mj,layout(index),sensor),s=new Trial(world);
  const {lines,guide:notes,mark}=guide(task,t,edition.explain);
  const start=()=>nested('trial',evaluate(s,mark,edition));
  let next=start(),last=null;
  return {mj:world.renderer,model:world.model,data:world.data,visual:world.visual,
    camera:camera(task),lines,guide:notes,language:'Python',source:source+'policy.py',
    sourceSpec:{id:'myjepa'},dt:.01,
    *tick(){
      for(;;){
        const event=next.next();
        if(event.done)return true;
        yield event.value;
        if(event.value.boundary)return event.value.final;
      }
    },
    lineDelay(){return s.seeing?.064:0},
    time(){return ((s.clock+s.settle)*.01).toFixed(2)+' s'},
    readout(){return stats(s,t)},
    detail(){
      const f=s.frame,observation={reads:s.shots.length,hits:s.hits.length,retries:s.retries,remaining:s.remaining,
        step:s.clock,votes:s.votes,errors:[...s.misses],done:Boolean(s.result)};
      if(f&&f!==last){
        observation.frame={name:f.name,k:f.k,rgb:f.rgb.slice()};last=f;
      }
      return {myjepa:observation};
    },
    reset(){next.return?.();s.restart();last=null;next=start()},
    result(){return s.result},
    dispose(){next.return?.();world.dispose()}
  };
}
