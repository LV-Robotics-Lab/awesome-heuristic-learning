import {runtime} from '../jepa2265/source.js';
import {original} from '../upstream.js';
import {levels} from './levels.js';
import {normals} from './random.js';
import {aircraft,observe} from './engine.js';
export const repo='travisergodic/isy-drone-heuristic-learning',prefix='https://github.com/'+repo+'/blob/'+levels.sha+'/hl_race/';
export const local=k=>'lsy-safe4-'+k.replaceAll('/','-');
export async function load(signal=new AbortController().signal){
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const [py,bridge,files]=await Promise.all([runtime(),
    fetch(new URL('controller.py',import.meta.url),{signal}).then(r=>{if(!r.ok)throw Error('Bridge unavailable');return r.text()}),
    Promise.all(Object.entries(levels.hashes).map(async ([k,digest])=>{
      const bytes=await original({repo,sha:levels.sha,path:'hl_race/'+k,file:local(k),digest,signal});
      return [k,decoder.decode(bytes)];
    })).then(Object.fromEntries)]);
  py.globals.set('draw',normals);
  py.runPython(bridge);
  const init=py.globals.get('initialize');
  try{init(JSON.stringify(files))}finally{init.destroy()}
  const reset=py.globals.get('reset'),decide=py.globals.get('decide');
  return {files:{...files,"controller.py":bridge},run(seed,key){
    const plane=aircraft(seed);
    reset(key,JSON.stringify(observe(plane)));
    return {plane,next(){
      const d=JSON.parse(decide(JSON.stringify(observe(plane))));
      const s=plane.step(d.u);
      return {d,s};
    }};
  }};
}
