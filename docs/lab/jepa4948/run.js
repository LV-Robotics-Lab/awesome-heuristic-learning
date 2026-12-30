import {invoke} from '../calls.js';
import {physics} from '../jepa2265/simulation.js';
import {camera} from '../jepa2265/optics.js';
import {controller} from './controller.js';
import {Score} from './score.js';
const digest='b8d2322680ab3e31da90031b26667485077e14ad5f04bca041cc3a0a54add98c';
const rad=x=>(x*180/Math.PI).toFixed(1)+'°';

export async function start(mj,options,signal,t){
  const [sim,code]=await Promise.all([
    physics(mj,import.meta.url,options.seed,digest,signal),controller(signal)
  ]);
  if(sim.meta.task!==options.task||sim.model.opt.timestep!==.004)throw Error('Trial mismatch');
  const {model:m,data:d}=sim,sensor=camera(sim,true);
  let score,step,frame,fresh,at,stage,visits,pressure;
  function reset(){
    sim.reset();
    const home=code.reset(sim.meta.seed,sensor);
    if(home.length!==16||home.some((v,i)=>!Number.isFinite(v)||Math.abs(v-d.ctrl[i])>1e-12))
      throw Error('Initial joint mismatch');
    d.ctrl.set(home);d.qpos.set(home);mj.mj_forward(m,d);
    score=new Score(sim);step=0;frame=null;fresh=false;at=null;stage='';visits=[];pressure=false;
  }
  reset();
  function event(kind,value){
    stage=kind;return {kind,value};
  }
  function* tick(){
    if(score.result)return true;
    const [need,checks]=invoke('need',()=>code.need());visits=checks;
    yield event('need',t('Cycle ','周期 ')+(1+step/5)+' · '+(need?'True':'False'));
    if(need){
      frame=invoke('Camera.view',()=>code.see(d.time));
      at=step;fresh=true;visits.push(...frame.lines);
      yield event('view','#'+frame.n+' · '+frame.azimuth.toFixed(1)+'° · '+frame.elevation.toFixed(1)+'°');
    }
    const [rows,path]=invoke('command',()=>code.command());
    visits.push(...path);
    yield event('command',t('5 × 16 values','5 × 16 个数')+' · L'+path.at(-1));
    const valid=invoke('joint limits',()=>score.bounds(rows));
    yield event('bounds',valid?'True':'False');
    for(const row of rows){
      if(score.shift&&(step===score.when||step===score.when+35)){
        pressure=step===score.when;
        invoke('xfrc_applied',()=>score.push(pressure));
        const v=pressure?score.force:[0,0];
        yield event(pressure?'push':'release',score.spec.letters[score.shift[0]]+' · '+v.map(x=>x.toFixed(3)).join(', ')+' N');
      }
      invoke('ctrl.set',()=>d.ctrl.set(row));
      yield event('ctrl',(step%5+1)+' / 5 · '+row[0].toFixed(3)+' · '+row[8].toFixed(3));
      invoke('mj_step',()=>mj.mj_step(m,d));
      step++;
      yield event('step',d.time.toFixed(3)+' s');
      if(!score.isLetters){
        invoke('Score.step',()=>score.inspect(step-1));
        yield event('contact',score.task==='cube'?score.held*4+' ms':score.lift.map(z=>z.toFixed(1)).join(' · ')+' mm');
      }
    }
    if(score.isLetters){
      invoke('letter checks',()=>score.letters(step-1));
      yield event('letter',score.lift.map(z=>z.toFixed(1)).join(' · ')+' mm');
    }
    if(step===5*score.n){
      const result=invoke('finish',()=>score.final(frame?.n??0));
      yield event('result',result.ok?'True':'False');
      return true;
    }
    return false;
  }
  function detail(){
    const pixels=fresh?frame.pixels:null;fresh=false;
    return {robot5:{at,pixels,stage,step,visits,frames:frame?.n??0,pass:score.result?.ok??null,
      pressure:pressure?score.spec.letters[score.shift[0]]:null}};
  }
  function readout(){
    const final=score.result?[t('Result','结果'),score.result.ok?t('Pass','通过'):t('Miss','未通过')]:
      [t('Images','图像'),frame?.n??0];
    const lift=Math.min(...score.lift).toFixed(1)+' mm',q=d.qpos;
    if(score.isLetters){
      const gap=Math.max(...score.goals.map(([x,y],i)=>Math.hypot(q[16+7*i]*1000-x,q[17+7*i]*1000-y)));
      return [[t('Max gap','最大偏差'),gap.toFixed(2)+' mm'],score.shift?
        [t('Push','推移距离'),score.moved.toFixed(1)+' mm']:[t('Min peak','最低峰值'),lift],final];
    }
    if(score.task==='cube')return [[t('Turn','转角'),rad(-q[23])],[t('Dual hold','最长双夹持'),score.longest*4+' ms'],final];
    if(score.task==='buds')return [[t('Lid','盒盖'),rad(q[30])],[t('Lid touch','触盖时间'),score.lidTouch*4+' ms'],final];
    return [[t('Left lift','左笔峰值'),score.lift[0].toFixed(1)+' mm'],
      [t('Right lift','右笔峰值'),score.lift[1].toFixed(1)+' mm'],final];
  }
  return {sim,code,tick,detail,readout,reset,get score(){return score},
    dispose(){sensor.dispose();code.dispose();sim.dispose()}};
}
