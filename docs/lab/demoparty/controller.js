import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {groups} from './simulation.js';
const digest='7b1fcc1c3f3ca133988b8f8bf1c8797b1fbd68beb23e6a8c66837a59dc04bff7';
const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

// Keep the controller unaware of any state other than the task name,
// requested images and 14 read-only encoders. Only the judge gets contacts.
export async function controller(resources,signal){
  const [py,bridge,{policy,judge}]=await Promise.all([
    runtime(['numpy','opencv-python']),fixed(new URL('bridge.py',import.meta.url),digest,signal),resources
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/policy.py',policy);py.FS.writeFile('/judge.py',judge);
  globalThis.jepa_enter=entered;
  py.runPython(bridge);
  const [reset,need,command,inspect]=['reset','need','command','inspect_state'].map(k=>py.globals.get(k));
  return {
    policy:text(policy),judge:text(judge),
    reset(task,layout,sim){return JSON.parse(reset(task,layout,groups[task].length,sim.modelInfo))},
    need(tick){return JSON.parse(need(tick))},
    command(tick,readings,pixels){
      return JSON.parse(pixels?command(tick,readings,pixels):command(tick,readings));
    },
    inspect(sim){
      const pairs=sim.pairs(),d=sim.data;
      return JSON.parse(inspect(pairs,d.xpos,d.xmat,d.qpos));
    },
    dispose(){
      for(const fn of [reset,need,command,inspect])fn.destroy();
      delete globalThis.jepa_enter;
    }
  };
}
