import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {program} from './inputs.js';

function copy(frame){
  const b=frame.getBuffer('u8');
  try{return b.data.slice()}finally{b.release();frame.destroy()}
}

// A batch can reuse an interpreter. Each policy has separate Python globals,
// fresh generators and its own sys.monitoring registration.
export async function controller({revision,input},signal,interpreter){
  const [py,script,bridge,observe]=await Promise.all([
    interpreter??runtime(),program(revision,signal,input),
    fixed(new URL('../jepa2265/bridge.py',import.meta.url),'da4db40d4fc9624179a429ff030f379dc0a61b73113da503150a3dd1b8890415',signal),
    fixed(new URL('observe.py',import.meta.url),'f5321cb984f99a07188e82c719ef7cc18d71d47ec5e82cfc50e7198b643de175',signal)
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/program.py',script.code);
  globalThis.jepa_enter=entered;
  const globals=py.runPython('dict()');
  py.runPython(bridge+'\n'+observe,{globals});
  const api=Object.fromEntries('activate reset resume lighting expose random_shift snapshot view release'
    .split(' ').map(name=>[name,globals.get(name)]));
  api.activate(revision);
  let pending=false,latest=null,mask=null,seen=0,used=null;
  return {
    source:script.source,code:script.code,random:api.random_shift,
    reset(meta){
      api.reset(meta.seed,meta.rng?JSON.stringify(meta.rng):'');
      pending=false;latest=used=mask=null;seen=0;
    },
    lighting(){return JSON.parse(api.lighting())},
    expose(rgb){
      seen++;pending=true;mask=latest=used=null;
      return copy(api.expose(rgb));
    },
    resume(){
      const sent=JSON.parse(api.resume());
      // The snapshot accompanies this actual send. There are no synthetic
      // calls/pauses or extra advances to explain an inference.
      used=null;
      if(pending){
        latest=used={...JSON.parse(api.snapshot()),seen};
        mask=copy(api.view());pending=false;
      }
      return sent;
    },
    get used(){return used},
    detail(){
      const value={seen,latest,mask};
      mask=null;
      return value;
    },
    dispose(){
      api.release();
      Object.values(api).forEach(fn=>fn.destroy());
      globals.destroy();
      delete globalThis.jepa_enter;
    }
  };
}
