import {fixed} from '../jepa2265/simulation.js';
import {loadPy312} from '../py312.js';
import {fixtures} from './fixtures.js';
import {world} from './world.js?v=e1890acd';

export async function setup(options,signal,compare=false){
  const {task,local}=options,program=fixtures.programs[task];
  if(!program)throw Error('Missing Sawyer program');
  const [sim,raw,bridge]=await Promise.all([
    world(task,signal,local),
    fixed(new URL('./'+task+'.py.txt',import.meta.url),program.sha,signal),
    fixed(new URL('./trace.py',import.meta.url),fixtures.bridge,signal)
  ]);
  try{
    signal.throwIfAborted();
    const py=await loadPy312();
    signal.throwIfAborted();
    py.runPython(bridge);
    const prepare=py.globals.get('prepare');
    let spans;
    try{spans=JSON.parse(prepare(raw,task,compare))}finally{prepare.destroy()}
    const restart=py.globals.get('restart'),begin=py.globals.get('begin'),advance=py.globals.get('advance');
    const code={raw,spans,restart,begin,next:()=>JSON.parse(advance()),
      version:py.runPython('np.__version__'),
      source:'https://github.com/tantansir/policy-golf/blob/'+fixtures.rev+'/'+program.path,
      destroy(){restart.destroy();begin.destroy();advance.destroy()}};
    return {sim,code,...(compare?{py}:{})};
  }catch(e){sim.close();throw e}
}
