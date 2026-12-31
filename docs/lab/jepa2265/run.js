import {invoke} from '../calls.js';
import {physics} from './simulation.js';
import {camera} from './optics.js';
import {controller} from './source.js';
import {Scene} from './scene.js';

const hash='2171551c1d952af72276204ecb43895f8d43523133dfba51bcef3867456d43ef';
const names=['head','wrist0','wrist1'];
export async function start(mj,options,signal,t){
  const [sim,code]=await Promise.all([
    physics(mj,import.meta.url,options.layout,hash,signal),controller(options.revision,signal)
  ]);
  if(sim.meta.task!==options.task||sim.model.opt.timestep!==.002)throw Error('Trial mismatch');
  return driveArm(sim,code,new Scene(sim,code),t);
}

// The goal-photo and rail challenges retain all camera, disturbance and
// actuator semantics. Only their controller and terminal placement test vary.
export function driveArm(sim,code,scene,t){
  const eye=camera(sim),d=sim.data;
  let frame,fresh,at,which,stage,visits,line;
  function reset(){
    scene.reset();
    frame=which=at=line=null;fresh=false;visits=[];stage='';
  }
  reset();
  function event(kind,value){
    stage=kind;
    return {kind,value};
  }
  function* tick(){
    if(scene.verdict)return true;
    visits=[];
    for(;;){
      const [kind,value,path,n]=invoke('policy.send',()=>code.resume());
      visits.push(...path);line=n;
      if(kind==='stop'){
        yield event('stop',scene.steps+' × 2 ms');
        const result=invoke('Scene.score',()=>scene.finish());
        yield event('score',result.success?'True':'False');
        return true;
      }
      if(kind==='monitor'){
        yield event('monitor','JEPA'[value[0]]+' → '+(value[1]+1)+'   '+value[2].toFixed(5)+' / '+value[3].toFixed(5));
        continue;
      }
      if(kind==='slot'){
        yield event('slot','JEPA'[value[0]]+' → '+(value[1]+1));
        continue;
      }
      if(kind==='request'){
        yield event('request','L'+n+' · '+names[value]);
        if(scene.samples.length>=100)break;
        const rgb=invoke('Scene.see',()=>{
          const light=invoke('light',()=>code.lighting());
          return invoke('render',()=>eye.fixed(value,light));
        });
        frame=invoke('noise',()=>code.expose(rgb));
        which=names[value];at=scene.steps;fresh=true;
        scene.frames[value]++;
        scene.samples.push([value,at]);
        yield event('see','#'+scene.samples.length+' · '+which+' · '+d.time.toFixed(3)+' s');
        continue;
      }
      yield event('action','L'+n+' · '+value[0].toFixed(3)+' · '+value[7].toFixed(3));
      if(scene.steps>=30000)break;
      invoke('ctrl.set',()=>d.ctrl.set(value));
      yield event('ctrl','L '+(d.ctrl[6]*1000).toFixed(1)+' · R '+(d.ctrl[13]*1000).toFixed(1)+' mm');
      if(scene.hand){
        const [name,x,y]=invoke('move_hand',()=>scene.carry());
        yield event('carry',name+' · '+x.toFixed(1)+', '+y.toFixed(1)+' mm');
      }
      invoke('mj_step',()=>scene.step());
      yield event('step',d.time.toFixed(3)+' s');
      if(scene.steps%10===0){
        invoke('observe',()=>scene.observe());
        const h=Object.values(scene.lift).map(z=>z.toFixed(1));
        yield event('sample',h.join(' · ')+' mm');
        if(sim.meta.shift&&scene.shifts.length<2&&!scene.hand){
          invoke('perturb',()=>scene.checkShift());
          yield event('shift',sim.meta.shift.block+' · '+scene.shifts.length+' / 2');
        }
      }
      return false;
    }
    scene.verdict={success:false,error:'timeout'};
    yield event('timeout',t('Timeout','超时'));
    return true;
  }
  function detail(){
    const pixels=fresh?frame:null;fresh=false;
    return {paired:{pixels,at,which,stage,visits,line,frames:scene.frames.slice(),steps:scene.steps,
      shifts:scene.shifts.length,pass:scene.verdict?.success??null,seed:sim.meta.seed}};
  }
  function readout(){
    const last=scene.verdict?[t('Result','结果'),scene.verdict.success?t('Pass','通过'):t('Miss','未通过')]:
      [t('Images','图像'),scene.samples.length];
    const u=scene.metrics();
    if('shifts' in u)return [[t('Max gap','最大偏差'),u.mm.toFixed(2)+' mm'],
      sim.meta.shift?[t('Moves','扰动次数'),u.shifts+' / 2']:[t('Max angle','最大转角'),u.deg.toFixed(1)+'°'],last];
    if('turn' in u)return [[t('Turn','转角'),u.turn.toFixed(1)+'°'],[t('Dual grip','已双爪夹持'),u.bimanual?'✓':'–'],last];
    if('lid' in u)return [[t('Lid','盒盖'),u.lid.toFixed(1)+'°'],[t('Bud height','耳机高度'),u.z.toFixed(2)+' mm'],last];
    return [[t('Black','黑笔'),u.black_z.toFixed(1)+' mm'],[t('Red','红笔'),u.red_z.toFixed(1)+' mm'],last];
  }
  return {sim,scene,code,tick,reset,readout,detail,get image(){return frame},
    dispose(){eye.dispose();code.dispose();sim.dispose()}};
}
