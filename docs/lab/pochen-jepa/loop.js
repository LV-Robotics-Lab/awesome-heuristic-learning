import {invoke,entered} from '../calls.js';
import {controller} from './transport.js';
import {functions} from './probes.js';

export const pathname=ids=>ids.map(line=>functions[line]).join(' › ');
const cameras=['head','wrist0','wrist1'];

// One tick ends after a physical command. A camera (or a whole series of
// observations and branches) can precede this command at the same pose.
export function trial(work,layout,{probes=true,sight='live'}={}){
  const {sim,code}=work,d=sim.data;
  if(!['live','gray','stale'].includes(sight)||sight==='stale'&&sim.meta.task!=='jepa_perturbation')throw Error('Unknown camera condition');
  let cached,scene,cameraRng,policy,reply,stepEvent,look,mask,request,values;
  let plan,lastLine,callPath,action,stroke,motion,detected,vision,task,trialNo,maskAt;
  function reset(){
    ({scene,cameraRng}=work.setup(layout));
    policy=controller(code.policy,{probes,onEntry:probes?stack=>entered('Rust › '+pathname(stack)):null});
    cached=null;
    stepEvent=lastLine=look=mask=request=reply=plan=action=stroke=motion=vision=task=null;
    callPath=[];values=[];detected=0;trialNo=0;maskAt=null;
  }
  reset();
  function signal(kind){
    stepEvent=kind;
    return kind;
  }
  function note(line,data,scan){
    if(line===249)motion={arm:data[0],n:data[1],hold:data[3],k:0};
    if(line===251)motion.k=data[0];
    if(line===252)motion.f=data[0];
    if(line===262)motion.hold=data[0];
    if(line===279)plan=data;
    if(line===358||line===360)vision=data;
    if(line===559)detected++;
    if(line===604)trialNo=data[2];
    if([363,379,384,387].includes(line))task=line;
    if(scan){
      mask=scan;maskAt=look?.serial;
    }
  }
  function* tick(){
    if(scene.verdict)return true;
    for(;;){
      // Nested entries come directly from the running Rust frame. The
      // suspended owner is attached to the yield in index.js.
      const stop=policy.resume(reply);
      reply=null;
      const {line,code,scan}=stop;
      lastLine=line;values=stop.values;callPath=stop.stack;
      if(code===4){
        yield signal('stop');
        invoke('Scene.score',()=>scene.finish());
        yield signal('score');
        return true;
      }
      if(code<0){
        note(line,values,scan);
        yield signal('probe');
        continue;
      }
      if(code<3){
        request=code;
        yield signal('request');
        // Mirror benchmark/test_benchmark.py::test_negative_controls. Its
        // replacements bypass Scene.see, including frame and noise counters.
        if(scene.frames[0]+scene.frames[1]+scene.frames[2]>=100)break;
        const {frame,light,at,origin}=invoke('Scene.see',()=>{
          if(sight==='gray')return invoke('full(128)',()=>({
            frame:new Uint8Array(230400).fill(128),at:scene.steps,origin:'gray'}));
          if(sight==='stale'&&code===0&&cached)return invoke('cached_head',()=>({...cached,origin:'stale'}));
          const light=invoke('camera_rng',()=>cameraRng.lighting());
          const pixels=invoke('render',()=>work.eye.fixed(code,light));
          scene.frames[code]++;
          const image={frame:invoke('PCG64',()=>cameraRng.noise(pixels)),light,at:scene.steps,origin:'live'};
          if(sight==='stale'&&code===0)cached=image;
          return image;
        });
        scene.samples.push([code,scene.steps]);
        reply=frame;
        look={camera:code,name:cameras[code],at,origin,serial:scene.samples.length,frame,light};
        mask=null;maskAt=null;
        yield signal('see');
        continue;
      }
      action=values;
      if(line===264&&motion)motion.k++;
      yield signal('action');
      if(scene.steps>=30000)break;
      if(action.length!==14||!action.every(Number.isFinite))throw Error('Expected 14 finite targets');
      invoke('ctrl.set',()=>d.ctrl.set(action));
      yield signal('ctrl');
      if(scene.hand){
        stroke=invoke('Scene.move_hand',()=>scene.carry());
        yield signal('carry');
      }
      invoke('mj_step',()=>scene.step());
      yield signal('step');
      if(scene.steps%10===0){
        invoke('Scene.observe',()=>scene.observe());
        yield signal('sample');
        if(sim.meta.shift&&scene.shifts.length<2&&!scene.hand){
          invoke('Scene.perturb',()=>scene.checkShift());
          yield signal('shift');
        }
      }
      return false;
    }
    scene.verdict={success:false,error:'timeout',steps:scene.steps,frames:scene.frames.slice()};
    yield signal('timeout');
    return true;
  }
  return {tick,reset,sim,layout,sight,get scene(){return scene},get look(){return look},
    get action(){return action},get policy(){return policy},
    info(){return {stepEvent,lastLine,callPath,values,mask,maskAt,look,request,plan,action,stroke,
      motion,detected,vision,task,trialNo}}};
}
