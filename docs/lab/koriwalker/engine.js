// One new Box2D world per terrain. Reuse Classic's physics adapter and stage.
// This experiment uses a dedicated numerical profile of the same solver.
import {entered,invoke,nested} from '../calls.js';
import {verified} from '../upstream.js';
import {loadBox,simulateBox} from '../classic/box/physics.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {program} from './program.js';

const checks={
  'world.wasm':'ea232080573c446299e7fdf2ab9d7db19eea3288abea66804698e0c1945540ea',
  'bridge.py':'9bba4158338c30352495524f3945aacd273a539e162b9baa465810e0dfd2e19d',
  'seeds.json':'088486129fc40f7ebe952b036a313542badc96bc7df1eabe180056b06a7f42a4',
  'policy.py.txt':'3fc090b1aae46eeab356cbb180399f8fe12ac655633c9f95c0cf55e342582479',
  'gym.py.txt':'18d52dcb793ed0221aac861c6f3be7103d1195ff628040c3d90811f8218354dd'
};
async function world(signal){
  const reply=await fetch(new URL('world.wasm',import.meta.url),{signal});
  if(!reply.ok)throw Error('Missing Box2D kernel');
  return loadBox(await verified(await reply.arrayBuffer(),checks['world.wasm']));
}
function motion(env,[phase,moving,knee]){
  Object.assign(env.gait,{phase,moving,knee});
}
function effort(env){
  const f=env.numpy2?Math.fround:x=>x;
  let step=0;
  for(const a of env.action)step=f(step+Math.abs(a));
  env.total=f(env.total+step);
  env.effort=f(env.total*f(.028));
}
function* suspended(event){yield event}

export async function open(signal=new AbortController().signal,verify=false){
  const read=f=>fixed(new URL(f,import.meta.url),checks[f],signal);
  const [py,kernel,bridge,seedData,policy,gym]=await Promise.all([
    runtime(),world(signal),read('bridge.py'),read('seeds.json'),read('policy.py.txt'),read('gym.py.txt')
  ]);
  signal.throwIfAborted();
  const panels=JSON.parse(seedData);
  const streams=new Map([...panels.holdout,...panels.replication]);
  globalThis.walker_entry=entered;
  py.runPython(bridge);
  const [prepare,restart,init,begin,advance]=['prepare','restart','init','begin','advance'].map(k=>py.globals.get(k));
  prepare(policy,gym,verify);
  function reset(seed,mode){
    const stream=streams.get(Number(seed));
    if(!stream)throw Error('Unknown Walker seed');
    restart();
    const env=simulateBox(kernel,'walker',stream);
    return Object.assign(env,{seed,mode,x0:env.pose[0],numpy2:mode!=='gym',total:0,effort:0});
  }
  function* decision(env,emit){
    if(env.steps===0){
      const [gait,p]=JSON.parse(invoke('init',()=>init(env.mode)));
      motion(env,gait);
      yield emit('init',p?'foot = '+p[16]+'   heel = '+p[17]:gait);
    }
    const s=env.state;
    yield emit('s',Array.from(s));
    invoke('begin',()=>begin(s));
    for(;;){
      const [line,value,status,owner]=JSON.parse(advance());
      motion(env,status);
      if(line===0){
        env.pending=env.numpy2?Float32Array.from(value):Float64Array.from(value);
        yield emit(0,value);
        break;
      }
      yield* nested(owner,suspended(emit(line,value)));
    }
    invoke('env.step',()=>env.step(env.pending));
    invoke('effort',()=>effort(env));
    yield emit('physics','r = '+env.reward.toFixed(4)+'   ∑ = '+env.score.toFixed(4));
    return env.done;
  }
  return {
    panels,reset,
    versions:verify?py.runPython('sys.version.split()[0]+" / NumPy "+np.__version__'):null,
    script:(mode,t=(en,zh)=>en)=>program(mode,mode==='gym'?gym:policy,t),
    tick:(env,emit)=>nested('decision',decision(env,emit)),
    dispose(){
      restart();
      for(const fn of [prepare,restart,init,begin,advance])fn.destroy();
      delete globalThis.walker_entry;
      kernel.dispose();
    }
  };
}
