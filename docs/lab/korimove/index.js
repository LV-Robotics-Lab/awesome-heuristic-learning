import {assets} from './assets.js';
import {world} from './world.js';
import {controller} from './runtime.js';
import {script,show} from './trace.js';
import {invoke,nested} from '../calls.js';

const fmt=(x,n=2)=>x.toFixed(n);
const modes={quad:['ease','recover','continue'],swim:['steer','blind','pulse']};

export async function load({mj,zh,seed,options={},signal=new AbortController().signal}){
  const dog=options.scene==='kori-quad',kind=dog?'quad':'swim',t=(en,cn)=>zh?cn:en;
  const fallback=dog?assets.panels.quad[0]:assets.panels.holdout[0];
  const [sim,code]=await Promise.all([world(mj,kind,signal),controller(kind,signal,options.verify)]);
  let step,mode,selected,phase,clock,wait,rolls,at,pending,applied,proposed,cmd,log,trail;
  const d=sim.d;
  function reset(next=selected,rule=mode){
    selected=Number(next)||fallback;
    if(!modes[kind].includes(rule))throw Error('Wrong policy for '+kind);
    mode=rule;
    log=script(dog,code.source,t,mode);
    sim.reset(selected);
    step=rolls=clock=0;
    at=phase=wait=pending=proposed=null;
    cmd=applied=Array(sim.m.nu).fill(0);
    trail=[[d.qpos[0],d.qpos[1]]];
  }
  reset(seed,options.rule||modes[kind][0]);
  function* suspended(event){yield event}
  function* decide(obs){
    code.begin(obs,step);
    for(;;){
      const [n,value,status,owner]=code.next();
      at=n;
      if(status)[phase,clock,wait,rolls]=status;
      if(dog&&n===219)proposed=value;
      if(n===0)pending=value;
      const event=log.emit(n,show(value));
      if(owner)yield* nested(owner,suspended(event));
      else yield event;
      if(!n)return value;
    }
  }
  function* environment(){
    const delta=invoke('integrate',()=>sim.integrate(cmd));
    step++;
    applied=cmd;pending=null;
    if(step%(dog?2:5)===0){
      trail.push([d.qpos[0],d.qpos[1]]);
      if(trail.length>90)trail.shift();
    }
    yield log.emit('physics',fmt(d.time,3)+' s · Δx '+fmt(delta[0],5)+' m');
    const reward=invoke('score',()=>sim.score(step,delta,rolls));
    if(options.record)options.record(dog?
      [...cmd,...d.qpos,reward,rolls,sim.up(),...d.sensordata.slice(6,9)]:
      [...cmd,...d.qpos,...d.qvel,reward],dog?d.sensordata.subarray(3,5):null);
    yield log.emit('score',fmt(reward,5)+' · Σ '+fmt(sim.stats.score,4));
  }
  function* tick(){
    at=proposed=null;
    if(!step){
      const gains=invoke('restart',()=>code.reset(mode));
      yield log.emit('init',dog?mode:JSON.parse(gains).map(show).join(' '));
    }
    const decideNow=!dog||step%2===0;
    if(dog)yield log.emit('gate','t = '+step+' · '+show(decideNow));
    if(decideNow){
      const obs=invoke('observe',sim.observe);
      yield log.emit('obs',show(Array.from(obs)));
      cmd=yield* nested('decision',decide(obs));
    }else{
      pending=cmd;
      yield log.emit('hold',show(cmd));
    }
    at=null;
    yield* nested('env.step',environment());
    return step>=1000;
  }
  function readout(){
    const a=sim.stats;
    return [[t('Return','回报'),fmt(a.score,1)],
      dog?[t('Speed','前速'),fmt(sim.vx())+' m/s']:[t('Forward','前进'),fmt(a.dx)+' m'],
      dog?[t('Regain','恢复用时'),a.regain_s>=0?fmt(a.regain_s)+' s':step===1000?t('Miss','未恢复'):'–']:
        [t('Peak drift','最大漂移'),fmt(a.max_drift)+' m']];
  }
  function detail(){
    return {motion:{step,seed:selected,phase,clock,wait,rolls,at,pending,applied,proposed,
      up:dog?sim.up():null,velocity:dog?sim.vx():d.qvel[0],trail,
      stats:{...sim.stats},jam:dog&&step>500&&step<=540}};
  }
  return {dt:sim.dt,model:sim.m,data:d,tick,reset,readout,detail,
    checkpoint:()=>dog&&step===500&&sim.stats.steps===500,
    result:()=>step===1000?{...sim.stats}:null,
    camera:{scene:options.scene,dog,zh,mode},language:'Python',source:code.link,
    get raw(){return code.raw(mode)},get lines(){return log.lines},get guide(){return log.guide},
    versions:code.versions,
    dispose(){code.destroy();sim.destroy()}};
}
