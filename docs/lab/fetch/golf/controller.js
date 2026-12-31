import {fixed} from '../../jepa2265/simulation.js';
import {runtime} from '../../jepa2265/source.js';
import {fixtures} from './fixtures.js';
import {world} from './world.js?v=e1890acd';

export async function setup(options,signal,compare){
  const {task,tag,local,legacy}=options,program=fixtures.programs[tag];
  const [sim,raw,bridge,modern]=await Promise.all([world(task,signal,local),
    fixed(new URL('./'+tag+'.py.txt',import.meta.url),program.sha,signal),
    fixed(new URL('./trace.py',import.meta.url),fixtures.bridge,signal),
    legacy?null:runtime()]);
  signal.throwIfAborted();
  const py=modern||await (await import('../../py312.js')).loadPy312();
  signal.throwIfAborted();
  py.runPython(bridge);
  const prepare=py.globals.get('prepare');
  let spans;
  try{spans=JSON.parse(prepare(raw,tag,compare))}finally{prepare.destroy()}
  const restart=py.globals.get('restart'),begin=py.globals.get('begin'),advance=py.globals.get('advance');
  const code={
    raw,restart,begin,spans,version:py.runPython('np.__version__'),next:()=>JSON.parse(advance()),
    source:'https://github.com/tantansir/policy-golf/blob/'+fixtures.rev+'/'+program.path,
    destroy(){restart.destroy();begin.destroy();advance.destroy()}
  };
  return {sim,code};
}
