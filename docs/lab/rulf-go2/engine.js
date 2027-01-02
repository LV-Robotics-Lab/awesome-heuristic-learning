import {runtime} from '../jepa2265/source.js';
import {load} from './assets.js';
import {simulator} from './world.js';

export async function init(signal,options={}) {
  const [py,world,{files,model},starts,bridge,observe]=await Promise.all([
    runtime(),simulator(signal,options),load('program.bin',signal),
    load('starts.bin',signal),load('bridge.py',signal),load('observe.py',signal)
  ]);
  signal.throwIfAborted();
  for(const [path,source] of Object.entries(files)){
    const name='/rulf/'+path;
    py.FS.mkdirTree(name.slice(0,name.lastIndexOf('/')));
    py.FS.writeFile(name,source);
  }
  Object.assign(globalThis,{rulfSelect:world.select,rulfAdvance:world.advance});
  py.runPython(bridge);
  const install=py.globals.get('install');
  try{install(JSON.stringify(model))}finally{install.destroy()}
  const direct=py.globals.get('direct');
  function input(c){
    if(c.scene==='pair'){
      if(!['V20','V29','raw'].includes(c.mode)||!Number.isInteger(c.row)||!starts.pairs[c.row>>1])throw Error('Invalid R37 input');
      const r=starts.pairs[c.row>>1];
      return c.row%2?r:{...r,push:[0.,0.]};
    }
    if(!Object.hasOwn(starts.abc,c.scene)||!['R35','early','keep','3','4','wait','later'].includes(c.mode))throw Error('Invalid R35 input');
    return starts.abc[c.scene];
  }
  const payload=c=>JSON.stringify([input(c),c.mode,c.cut??546]);
  const info={src:files,model,fused:world.fused};
  py.runPython(observe);
  const start=py.globals.get('start'), resume=py.globals.get('resume');
  function run(config){
    start(payload(config));
    let closed=false;
    return {
      batch(n,cycles){
        if(closed||!Number.isSafeInteger(n)||n<1)throw Error('Invalid Rulf step count');
        const events=JSON.parse(resume(n,cycles));
        if(events.at(-1).last){
          closed=true;
          events.at(-1).counts=world.counts();
        }
        return events;
      }
    };
  }
  return {info,run,direct:c=>({...JSON.parse(direct(payload(c))),...world.counts()}),
    observe:world.observe,dispose:world.dispose};
}
