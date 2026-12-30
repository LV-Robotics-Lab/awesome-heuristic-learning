import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';

export async function controller(signal,compare,single=false){
  const [py,text,bridge]=await Promise.all([runtime(),
    fixed(new URL('./arm.py.txt',import.meta.url),fixtures.program,signal),
    fixed(new URL('./bridge.py',import.meta.url),fixtures.bridge,signal)]);
  signal.throwIfAborted();
  // The separately labelled local ablation removes just the tap gate.
  // Keep every source line aligned and show the exact change in the code tab.
  const gate='            self.ver >= 5\n';
  const program=single?text.replace(gate,'            False # local\n'):text;
  if(single&&(text.split(gate).length!==2||program.length!==text.length))
    throw Error('Expected exactly one tap gate');
  py.runPython(bridge);
  const prepare=py.globals.get('prepare');
  try{prepare(program,compare)}finally{prepare.destroy()}
  const restart=py.globals.get('restart'),begin=py.globals.get('begin'),advance=py.globals.get('advance');
  return {
    restart,begin:obs=>begin(obs.observation,obs.desired_goal),
    next:()=>JSON.parse(advance()),raw:program,
    source:'https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+fixtures.revision+'/extensions/fetch/arm.py',
    destroy(){restart.destroy();begin.destroy();advance.destroy()}
  };
}
