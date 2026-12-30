import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {entered} from '../calls.js';
import {fixtures} from './fixtures.js';

export const base='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+fixtures.commit+'/extensions/adroit/';

export const pulseSource='https://x.com/advay_c/status/2138148505688461650';
export async function controller(task,signal,compare){
  const filename=task+'.py';
  const checked=(file,local=file+'.txt')=>fixed(new URL(local,import.meta.url),fixtures.files[file],signal);
  if(task==='pulse'){
    const [py,raw,adapter]=await Promise.all([runtime(),checked('pulse.py.txt','pulse.py.txt'),checked('pulse.py','pulse.py')]);
    signal.throwIfAborted();
    globalThis.adroit_enter=entered;
    py.runPython(adapter);
    const setup=py.globals.get('prepare');
    try{setup(raw,compare)}finally{setup.destroy()}
    const restart=py.globals.get('restart'),begin=py.globals.get('begin'),advance=py.globals.get('advance');
    return {restart,begin,next:()=>JSON.parse(advance()),source:pulseSource,raw,
      destroy(){restart.destroy();begin.destroy();advance.destroy();delete globalThis.adroit_enter}};
  }
  const [py,text,helper,bridge]=await Promise.all([runtime(),checked(filename),checked('door.py'),checked('bridge.py','bridge.py')]);
  signal.throwIfAborted();
  py.FS.writeFile('/home/pyodide/door.py',helper);
  globalThis.adroit_enter=entered;
  py.runPython(bridge);
  const prepare=py.globals.get('prepare');
  try{prepare(task,text,compare)}finally{prepare.destroy()}
  const restart=py.globals.get('restart'),begin=py.globals.get('begin'),advance=py.globals.get('advance');
  const helperText=helper.split('\nclass Door:')[0].trimEnd();
  return {restart,begin,next:()=>JSON.parse(advance()),
    source:base+filename,raw:'# '+filename+'\n'+text+'\n# door.py\n'+helperText+'\n',
    destroy(){restart.destroy();begin.destroy();advance.destroy();delete globalThis.adroit_enter}};
}
