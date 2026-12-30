import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {at} from './world.js';

const digest='9d94c41b8d76b4bf96907c20d3d63882dfff05831a1e5bd7e321e4f341ece1d2';

function copy(out,proxy,type='f64'){
  const block=proxy.getBuffer(type);
  try{
    if(block.data.length!==out.length)throw Error('MuJoCo buffer length');
    out.set(block.data);
  }finally{block.release()}
}

export function python(signal){
  return Promise.all([runtime(['numpy','pillow']),fixed(at('bridge.py'),digest,signal)]);
}

export function controller(sim,{compact,formatted,remote},[py,bridge]){
  const {mj,m,d}=sim;
  py.FS.mkdir('/simulation');py.FS.mkdir('/assets');
  py.FS.writeFile('/simulation/__init__.py','');
  py.FS.writeFile('/policy.py',compact);
  py.FS.writeFile('/readable.py',formatted);
  for(const path of ['assets/piper_description.urdf','simulation/letters.py','simulation/piper.py','utils.py'])
    py.FS.writeFile('/'+path,remote[path]);
  let steps=0;
  py.registerJsModule('letters_host',{
    meta:sim.meta,enter:entered,warning:sim.warning,pairs:sim.pairs,
    copy(name){return d[name].slice()},
    reset(){mj.mj_resetData(m,d);steps=0},
    forward(q,ctrl,forces,color){
      copy(d.qpos,q);copy(d.ctrl,ctrl);copy(d.xfrc_applied,forces);copy(m.geom_rgba,color,'f32');
      mj.mj_forward(m,d);
    },
    integrate(ctrl,forces,count){
      copy(d.ctrl,ctrl);copy(d.xfrc_applied,forces);
      for(let i=0;i<count;i++)mj.mj_step(m,d);
      steps+=count;
    }
  });
  py.runPython(bridge);
  const names=['reset','resize','resume','step','remember','score'];
  const f=Object.fromEntries(names.map(key=>[key,py.globals.get(key)]));
  return {
    reset(seed,mode,detail){return JSON.parse(f.reset(seed,mode,detail))},
    resize(raw){
      const frames=f.resize(raw),buf=frames.getBuffer('u8');
      try{return buf.data.slice(0,224*224*3)}
      finally{buf.release();frames.destroy()}
    },
    resume(detail){return JSON.parse(f.resume(detail))},
    step(){return JSON.parse(f.step())},
    remember(){return JSON.parse(f.remember())},
    score(){return JSON.parse(f.score())},
    get steps(){return steps},
    dispose(){for(const fn of Object.values(f))fn.destroy();py.unregisterJsModule('letters_host')}
  };
}
