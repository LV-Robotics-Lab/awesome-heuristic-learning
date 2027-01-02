import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';
import {loadPolicy as previous} from '../nerone/controller.js';
export {bind} from '../nerone/controller.js';
const adapter='14e2f27fdf9103ddc0bb38d8075d218e774a9925269df69e76d6614e1c0af8d7';
export const source='https://github.com/yusenthebot/GraspByCode/blob/'+fixtures.revision+'/sim/golf.py';

export async function loadPolicy(signal,rule=20,python=null){
  if(rule===13)return previous(signal,13,python);
  const [py,original,shim]=await Promise.all([
    python||runtime(['numpy','scipy']),
    fixed(new URL('golf.py.txt',import.meta.url),fixtures.sha,signal),
    fixed(new URL('bridge.py',import.meta.url),adapter,signal)
  ]);
  signal.throwIfAborted();
  const raw=original;
  py.FS.writeFile('/nero_policy.py',raw);
  py.runPython(shim);
  const start=py.globals.get('begin'),next=py.globals.get('resume');
  return {raw,start,next,destroy(){start.destroy();next.destroy()}};
}
