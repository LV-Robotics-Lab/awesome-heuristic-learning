import {invoke,nested} from '../calls.js';
import {build} from './fixture.js';
import {Contact,targets} from './world.js';
import {controller} from './controller.js';
import {notes,phase,verdict} from './notes.js';

const mm=x=>(x*1000).toFixed(1);
const degrees=x=>(x*180/Math.PI).toFixed(1)+'°';
const xyz=(p,n=3)=>p.slice(0,n).map(mm).join(', ');

export function stageData(sim){
  const {xml,...scene}=sim.scene;
  return {camera:{scene:'code2jepa'},visual:{shapes:[],meshes:{},cell:{...scene,ids:sim.ids}}};
}

export function gauges(sim,t){
  const {final,placed,mask,cube,bud,task,peak,pushes}=sim;
  const end=final?[t('Local test','本地判据'),verdict(final,t)]:
    [t('Step','控制步'),sim.tick+' / '+sim.scene.limit];
  if(cube)return [[t('Turn','转角'),degrees(sim.hinge)],[t('Dual grip','双爪受力'),sim.inspectedAt===sim.tick?sim.turning:'…'],end];
  const current=sim.inspectedAt===sim.tick;
  const count=[t('In place','就位'),current?placed+' / '+peak.length:'…'];
  if(bud)return [count,[t('Lid','盖角'),degrees(sim.hinge)],end];
  if(pushes.length)return [count,[t('Push','推移'),current?mm(pushes.at(-1).moved)+' mm':'…'],end];
  return [count,task==='marker'?[t('Lift','最高位置'),current?mm(Math.max(...peak))+' mm':'…']:[t('Pads','夹指'),sim.loadedAt===sim.tick?mask.join(' '):'…'],end];
}

export function* integrate(sim,keys,t){
  const event=invoke('pulse',()=>sim.pulse());
  if(event)yield {line:keys.force,value:sim.parts[event.index]+' · '+event.force.toFixed(3)+' N'};
  invoke('step',()=>sim.step());
  yield {line:keys.advance,value:sim.data.time.toFixed(3)+' s'};
  const mask=invoke('loads',()=>sim.loads());
  yield {line:keys.loads,value:'['+mask.join(', ')+']'};
  if(event){
    invoke('release',()=>sim.release());
    yield {line:keys.clear,value:'0 N'};
  }
  invoke('inspect',()=>sim.inspect());
  const check=sim.cube?degrees(sim.hinge):sim.placed+' / '+(sim.count??sim.peak.length);
  yield {line:keys.check,value:check+' · '+sim.stable+' '+t('quiet','静置')};
  if(sim.warning||sim.tick>=sim.scene.limit){
    const result=invoke('judge',()=>sim.judge());
    yield {line:keys.score,value:verdict(result,t)};
    return true;
  }
  return false;
}

export function details(sim){
  return {commandTick:sim.tick,pending:sim.pending,mask:sim.loadedAt===sim.tick?sim.mask.slice():[],
    applied:sim.active?sim.parts[sim.active.index]:null,score:sim.final,
    shifts:sim.pushes.map(p=>p.moved),hinge:sim.hinge};
}

export function run(mj,options,py,t){
  const scene=build(options),sim=new Contact(mj,scene);
  const {task}=scene,{model,data,cube}=sim;
  const {keys,lines,guide}=notes(scene,t);
  let trace,active,hands,observed;
  function clear(){trace=active=hands=observed=null}
  clear();
  function* tick(){
    if(!sim.tick){
      clear();
      const events=invoke('begin',()=>py.begin(task));
      trace={lines:events,step:0,kind:'Policy'};
      yield {line:keys.begin,value:task+' · 50 Hz'};
    }
    trace=null;
    observed=invoke('observe',()=>sim.observe());
    yield {line:keys.sense,value:cube?xyz(observed,2)+' mm':observed[0].length+' × 6 · '+sim.tick};
    const command=invoke('command',()=>py.act(observed,sim.tick));
    ({active,hands}=command);
    trace={lines:command.lines,step:sim.tick,kind:'act'};
    const label=phase(active,t),item=sim.parts[active.item];
    yield {line:keys.act,value:(item?item+' · ':'')+label+(active.j?' '+active.j+'/'+active.n:'')};
    const setpoint=invoke('targets',()=>targets(hands,cube));
    invoke('ctrl.set',()=>data.ctrl.set(setpoint));
    yield {line:keys.target,value:'Z '+mm(hands[0][2])+' / '+mm(hands[1][2])+' mm'};
    return yield* nested('integrate',integrate(sim,keys,t));
  }
  return {model,data,dt:.02,sim,keys,...stageData(sim),guide,lines,raw:py.raw,source:py.source,
    language:'Python',tick,reset(){clear();sim.reset()},kick:()=>sim.queue(),
    readout:()=>gauges(sim,t),detail:()=>({...details(sim),python:trace,active,hands,observed}),
    destroy(){sim.destroy();py.destroy()}};
}
export async function load({mj,id='code2jepa',options={task:'push',seed:0,offset:[0,0]},zh=false,signal}){
  const t=(en,cn)=>zh?cn:en;
  if(id==='jepa999')return (await import('./cheng.js')).create(mj,options,signal,t);
  return run(mj,options,await controller(signal),t);
}
