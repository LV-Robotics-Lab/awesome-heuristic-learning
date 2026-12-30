import {assets} from './assets.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {entered} from '../calls.js';

export async function controller(kind,signal,verify){
  const dog=kind==='quad', file=dog?'restart.py':'policy.py';
  const link='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+assets.commit+
    (dog?'/methods/quadruped/':'/extensions/swimmer/')+file;
  const read=name=>fixed(new URL(name,import.meta.url),assets.files[name],signal);
  const [py,source,bridge,gait]=await Promise.all([
    runtime(),read(file+'.txt'),read('bridge.py'),dog?read('gait.json'):null
  ]);
  signal.throwIfAborted();
  globalThis.movement_entry=entered;
  if(dog)py.FS.writeFile('/home/pyodide/gait.json',gait);
  py.runPython(bridge);
  const [prepare,reset,begin,advance]=['prepare','restart','begin','advance'].map(k=>py.globals.get(k));
  prepare(kind,source,!!verify);
  const jam=dog?py.runPython("json.dumps(program['command'].tolist())"):null;
  function raw(mode){
    if(dog)return source+'\n# Selected RestartJam type = '+mode+'\n# faults()[30] = '+jam+
      '\n# gait.json\n'+gait.trimEnd().split('\n').map(x=>'# '+x).join('\n')+'\n';
    return mode==='steer'?source:source+'\n# '+mode+' · USAGE.md\ngain[:, :'+(mode==='blind'?1:6)+'] = 0\n';
  }
  return {source,link,raw,reset,begin,next:()=>JSON.parse(advance()),
    versions:verify?py.runPython('sys.version.split()[0]+" / NumPy "+np.__version__'):null,
    destroy(){
      for(const fn of [prepare,reset,begin,advance])fn.destroy();
      delete globalThis.movement_entry;
    }};
}
