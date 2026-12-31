import {invoke,entered,nested} from '../calls.js';
import modelInfo from '../g1walk/model.js';
import {solver,world} from '../vendor/mj315/index.js?v=pelvis';
import {payload} from '../vendor/mj315/payload.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {describe} from './notes.js';

const source='https://x.com/jingze4042/status/2137995146826588307';
const exact=(file,sha,signal)=>fixed(new URL(file,import.meta.url),sha,signal);
const number=x=>x.toFixed(4);

// The command, body pose sensor, force injector and physics step are outside
// f. The 19 lines between the sensor read and force are the posted body.
export async function load({zh,signal,options={}}){
  const [api,bytes,py,raw,bridge]=await Promise.all([
    solver(signal,options.accelerate),
    payload(new URL('../g1walk/scene.bin',import.meta.url),modelInfo,signal),runtime([]),
    exact('policy.py.txt','eac98bf4b60d2ae317408c0a74f0c31236a288e572d612da74c9f69a274b2464',signal),
    exact('bridge.py','420e74ba34965b8378b2a7336bc08d4ab6e668930d31142b7a4ebc4c02c1e2ad',signal)
  ]);
  signal?.throwIfAborted();
  py.FS.writeFile('/policy.py',raw);
  globalThis.g1_enter=entered;
  py.runPython(bridge,{filename:'bridge.py'});
  const f=py.globals.get('program'),initial=py.globals.get('initial');
  const mj=world(api,bytes),{model,data}=mj;
  if(model.nu!==29||model.bodyName(1)!=='pelvis'||model.opt.timestep!==.002||
     model.geom_priority.filter(x=>x===1).length!==8)throw Error('G1 scene mismatch');
  model.geom_priority.forEach((p,i)=>{if(p===1)model.geom_friction[3*i]=.8});
  let force,degrees,phase,dir,start;
  function configure(settings){
    ({force=40,degrees=270,phase=2}=settings);
    if(![0,30,40,60].includes(force)||!(degrees>=0&&degrees<360&&degrees%30===0)||
      !Number.isInteger(phase)||phase<0||phase>7)throw Error('Unknown pulse');
    const phi=degrees*Math.PI/180;
    dir=[Math.cos(phi),Math.sin(phi)];
    start=1500+Math.round(phase*500*2*Math.PI/9.4/8);
  }
  configure(options);
  const lines=[
    'x, y, w = command(t)',
    'r, p, z, a, b, g = pelvis(d)',
    'def f(t,x,y,w,r,p,z,a,b,g):',
    ...raw.trimEnd().split('\n').slice(2).map(l=>' '+l),
    'd.ctrl[:] = targets',
    'd.xfrc_applied[1,:2] = push(step)',
    'mj_step(model, d)'
  ];
  function unpack(v){
    try{return v.toJs()}finally{v.destroy()}
  }
  const {qpos:pos,qvel:vel,xfrc_applied:external}=data;
  let step,applied,low,atFive,last,status;
  function reset(){
    mj.mj_resetData();
    pos[2]=.75;
    pos.set(unpack(initial()),7);
    mj.mj_forward();
    step=applied=0;status='';low=pos[2];last=atFive=null;
  }
  function pelvis(){
    const w=pos[3],x=pos[4],y=pos[5],z=pos[6];
    return [
      invoke('atan2',()=>Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y))),
      invoke('asin',()=>Math.asin(Math.max(-1,Math.min(1,2*(w*y-x*z))))),
      invoke('atan2',()=>Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))),
      ...vel.subarray(3,6)
    ];
  }
  function* run(args){
    const program=f(...args);
    try{
      yield {line:2,value:'t '+args[0].toFixed(3)+' s'};
      for(;;){
        const {value,done}=program.next();
        if(done){
          const targets=unpack(value);
          yield {line:21,value:'29   '+targets.slice(0,3).map(number).join('  ')+' …'};
          return targets;
        }
        const split=value.indexOf(' ');
        yield {line:Number(value.slice(0,split)),value:value.slice(split+1)};
      }
    }finally{program.destroy()}
  }
  function push(){
    applied=step>=start&&step<start+50?force:0;
    external[6]=dir[0]*applied;
    external[7]=dir[1]*applied;
  }
  function* tick(){
    const t=data.time;
    if(step===2500)atFive=pos.slice(0,2);
    const cmd=invoke('command',()=>[step>=250?.3:0,0,0]);
    yield {line:0,value:cmd.map(number).join('  ')};
    const obs=invoke('pelvis',pelvis);
    yield {line:1,value:obs.map(number).join('  ')};
    const args=[t,...cmd,...obs],ctrl=yield* nested('f',run(args));
    invoke('ctrl.set',()=>data.ctrl.set(ctrl));
    yield {line:22,value:'L '+number(ctrl[3])+'   R '+number(ctrl[9])+' rad'};
    invoke('push',push);
    yield {line:23,value:applied+' N   ['+external[6].toFixed(2)+', '+external[7].toFixed(2)+']'};
    invoke('mj_step',()=>mj.mj_step());
    if(mj.warning())throw Error('MuJoCo reported a numerical warning');
    step++;low=Math.min(low,pos[2]);
    if(low<.45)status='fell';
    else if(step===3500){
      last=[(pos[0]-atFive[0])/2,(pos[1]-atFive[1])/2];
      status=last[0]>=.20&&last[0]<=.40&&Math.abs(last[1])<=.15?'recovered':'drift';
    }
    options.debug?.(args,ctrl,pos);
    yield {line:24,value:data.time.toFixed(3)+' s'};
    return !!status;
  }
  function readout(){
    return [[last?(zh?'末两秒均速':'Last 2 s'):zh?'前向速度':'Forward',(last?.[0]??vel[0]).toFixed(3)+' m/s'],
      [zh?'骨盆高度':'Hip height',pos[2].toFixed(3)+' m']];
  }
  function detail(){
    const [w,x,y,z]=pos.subarray(3,7);
    // In the pinned model the pelvis COM is 76.05 mm below its local origin.
    const center=[pos[0]-.1521*(x*z+w*y),pos[1]-.1521*(y*z-w*x),pos[2]-.07605*(1-2*(x*x+y*y))];
    return {pulse:{step,start,applied,force,degrees,phase,dir,center,status,last,low,hip:[...pos.slice(0,3)]}};
  }
  const camera={target:[0,0,.68],eye:[2.73,-1.67,1.56],fit:.77,fov:36,follow:true,scene:'g1walk'};
  reset();
  return {mj,model,data,source,lines,raw,readout,tick,reset,detail,configure,camera,guide:describe(zh),
    language:'Python · 996 B',checkpoint:()=>step===start};
}
