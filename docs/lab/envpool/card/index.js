import {invoke,nested} from '../../calls.js';
import {scene} from './scene.js';
import {program} from './guide.js';
import {control} from './controller.js';
import {simulation,DT,PUSH_AT,PUSH_FOR,MAX} from './physics.js';
import {policies,resources,tree} from './source.js';

export const fallbackSeed=74;
export function session(mode,trial,files,t){
  const world=simulation(files),{model,data,mj}=world;
  const {ids,lines,guide}=program(mode,t);
  const hand=mode==='handstand';
  const force=trial==='side'?(hand?6:95):0;
  const display={};
  let last,tableSent;
  function report(key,value){
    last=key;
    return {line:ids[key],value};
  }
  const policy=control(mode,files.program,report,display);
  function reset(seed){
    for(const key of Object.keys(display))delete display[key];
    last=null;
    tableSent=false;
    policy.reset();
    world.reset(seed??fallbackSeed);
  }
  function* tick(){
    if(world.state().finished)return true;
    if(!policy.ready)yield* nested('Policy.load',policy.unpack());
    for(const key of Object.keys(display))delete display[key];
    const x=invoke('observe',world.sense);
    display.observedHeight=x[0];
    display.observedForce=[x[273],x[274]];
    yield report('observe',x[0].toFixed(4)+' m');
    const u=yield* policy.step(x);
    invoke('d.ctrl.set',()=>data.ctrl.set(u));
    yield report('write',Math.max(...u.map(Math.abs)).toFixed(4));
    const n=world.state().steps;
    const pulse=force&&n>=PUSH_AT&&n<PUSH_AT+PUSH_FOR;
    if(pulse){
      invoke('set_torso_force',()=>world.force(force));
      yield report('push','+Y  '+force+' N   '+(n-PUSH_AT+1)+' / '+PUSH_FOR);
    }else world.force(0);
    const speed=invoke('mj_step',world.advance);
    yield report('physics',speed.toFixed(4)+' m/s');
    const state=invoke(hand?'check_handstand':'evaluate',world.evaluate);
    yield report('result',hand?state.distance.toFixed(4)+' m':state.reward.toFixed(4)+'   ∑ '+state.total.toFixed(3));
    return state.finished;
  }
  function detail(){
    const m=world.state(),table=!tableSent&&policy.table;
    if(table)tableSent=true;
    return {card:{...m,mode,force,last,...display,applied:Array.from(data.ctrl),...(table?{table}:{})}};
  }
  const reasons={head:t('Head low','头过低'),feet:t('Feet low','脚过低'),height:t('Fell','跌倒'),
    tilt:t('Tilt limit','倾斜越界'),limit:t('Joint limit','关节越界')};
  function readout(){
    const m=world.state();
    return [[m.cause?reasons[m.cause]:t('Step','步数'),m.steps+' / '+MAX],
      hand?[t('Distance','前进'),m.distance.toFixed(3)+' m']:[t('Return','累计奖励'),m.total.toFixed(2)]];
  }
  function checkpoint(target){
    const step=target==='after'?PUSH_AT+PUSH_FOR:PUSH_AT;
    return world.state().steps===step&&last==='result';
  }
  return {model,mj,data,dt:DT,reset,tick,detail,readout,checkpoint,
    lines,guide,source:tree+policies[mode],raw:files.program,language:'Python · NumPy',
    visual:{shapes:scene.shapes,meshes:scene.meshes,cardMotors:scene.motors},
    camera:{scene:'humanoid',target:[0,0,hand?.79:.87],eye:[1.23,-3.84,1.32],fit:hand?1.31:1.1,follow:true}};
}

export async function load({signal,t,mode,trial}){
  const files=await resources(mode,signal);
  return session(mode,trial,files,t);
}
