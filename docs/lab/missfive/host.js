// The Python/JS boundary follows Misakago's src/five/live/five.worker.ts.
// Copyright 2026 Misakago and contributors. Apache-2.0, LICENSE.txt and NOTICE.txt.
// Changes here keep one live trial, its most recent image and the call log.
import {entered,invoke} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {files,revision,bridge} from './sources.js';
import {createLive} from './live.js';
import {meter} from './measure.js';

const policies={release:'policy.py',once:'01_once.py',rescan:'02_rescan.py'};
export async function prepare(signal=new AbortController().signal){
  const assets={};
  const fetchFile=async(name,sha)=>{
    assets[name]=await fixed(new URL(name,import.meta.url),sha,signal);
  };
  const [py]=await Promise.all([runtime(['numpy','opencv-python']),fetchFile('bridge.py',bridge),
    ...Object.entries(files).map(([name,f])=>fetchFile(name,f.sha))]);
  signal.throwIfAborted();
  const host={enter:entered,sense:null};
  py.registerJsModule('five_host',host);
  for(const [key,text] of Object.entries(assets))py.FS.writeFile(key,text);
  py.runPython(assets['bridge.py']);
  const api=py.globals.get('adapter');
  const fns=['prepare','begin','resume'].map(k=>py.globals.get(k));
  const [compile,begin,resume]=fns;
  return {
    py,api,host,begin,resume,
    program(name){
      const key=policies[name],meta=files[key];
      const raw=assets[key],source='https://github.com/Misakago/make-it-miss/blob/'+revision+'/'+meta.path;
      return {meta,source,raw,rows:JSON.parse(compile(raw))};
    },
    dispose(){
      host.sense=null;
      for(const fn of fns)fn.destroy();
      api.destroy();
    }
  };
}

const mm=v=>1000*v;
const degrees=v=>v*180/Math.PI;
export function hardware(mj,context,options,make=createLive){
  const {task,shift,layout,fixture}=options;
  const {api}=context;
  const scene=JSON.parse(api.setup(task,shift===1,layout));
  let audit,rgb,guards=0,ticks=0,force=null;
  const views=[],actions=[],pulses=[];
  const observe=api.observe;
  const sim=make(mj,scene.xml,{...scene.options,software:fixture==='software',
    guard(){
      guards++;
      invoke('meter.guard',audit.guard);
    },
    observe(s){
      ticks++;
      const state=invoke('meter.state',audit.state);
      const applied=invoke('adapter.observe',()=>observe(state));
      invoke('meter.apply',()=>audit.apply(applied));
      if(applied){
        const [i,x,y,,,,mz]=JSON.parse(applied)[0];
        const name=s.header.bodies[i];
        if(!force||name!==force.name){
          force={name,at:s.elapsed,x,y,mz};
          pulses.push(force);
        }
      }else force=null;
    }
  });
  audit=meter(sim);
  api.bind(audit.meta,audit.state());
  const meta=JSON.parse(audit.meta);
  const indices=name=>meta.jnt_qposadr[meta.joints.indexOf(name)];
  const sensor=(path='see')=>invoke(path+' › Live.see',()=>{
    if(views.length>=64)throw Error('Observation limit');
    rgb=sim.see();
    views.push(sim.elapsed);
    return rgb;
  });
  const move=args=>{
    if(!views.length||actions.length>=96)throw Error('Motion limit');
    actions.push([sim.elapsed,...args]);
    return sim.move(...args);
  };
  // Privileged inspection only. The desired gap, servo setpoint and measured
  // opening differ both while accelerating and during two-pad contact.
  function hand(arm){
    const name='arm'+arm;
    const q=key=>sim.d.qpos[indices(name+key)];
    const offset=arm?7:0,ctrl=sim.d.ctrl.subarray(offset);
    const home=arm?[0,.196,.02]:[.245,.16,.17];
    const j=arm?4:5;
    return {
      measured:[...['x','y','z'].map((k,i)=>mm(home[i]+q(k))),degrees(q('a')),
        mm(.106+q('_0')+q('_1')),arm?0:degrees(q('r'))],
      setpoint:[...home.map((v,i)=>mm(v+ctrl[i])),degrees(ctrl[3]),
        mm(.106+ctrl[j]+ctrl[j+1]),arm?0:degrees(ctrl[4])]
    };
  }
  function result(seconds,error){
    const score=JSON.parse(invoke('adapter.score',()=>api.score()));
    const stats=invoke('meter.status',audit.status);
    const ok=!!score.ok&&!error&&!stats.arms_hit&&!stats.warnings&&stats.penetration_mm<=2&&
      sim.d.qpos.every(Number.isFinite)&&sim.d.qvel.every(Number.isFinite);
    return {task,shifted:shift===1,seed:layout,score,seconds,views:views.length,moves:actions.length,
      ok,error,...stats,camera_backend:sim.cameraBackend};
  }
  return {
    sim,views,actions,pulses,move,sensor,hand,result,
    get rgb(){return rgb},get force(){return force},
    get ticks(){return ticks},get guards(){return guards},
    dispose(){observe.destroy();sim.dispose()}
  };
}
