import {runtime} from '../jepa2265/source.js';
import {pin} from './pin.js';
import {originals} from './assets.js';

// Isolated CPython instance in the worker. The host has no route to change
// the firmware's decision or choose a camera frame based on its outcome.
let loaded;
export function interpreter(){
  return loaded??=Promise.all([runtime(),originals()])
    .then(([py,source])=>{
      py.FS.writeFile('/gait.zip',source);
      py.runPython("import zipfile\nzipfile.ZipFile('/gait.zip').extractall('/gait')");
      py.FS.unlink('/gait.zip');
      const bridge=py.FS.readFile('/gait/browser/bridge.py',{encoding:'utf8'});
      py.runPython(bridge+"\ninstall('/gait')");
      const functions=['start','noise','slots','finish'].map(key=>py.globals.get(key));
      const [start,noise,slots,finish]=functions;
      function texts(){
        const entries=Object.keys(pin.sources).filter(k=>!k.endsWith('.npz'));
        return Object.fromEntries(entries.map(k=>[k,py.FS.readFile('/gait/'+k,{encoding:'utf8'})]));
      }
      function read(proxy,kind){
        const buf=proxy.getBuffer(kind);
        try{return buf.data.slice()}finally{buf.release();proxy.destroy()}
      }
      function inputs(cfg){
        const h=start(JSON.stringify(cfg));
        let array;
        try{
          const values=read(noise(),'f64');
          const times=cfg.camera==='off'?new Int32Array():read(slots(),'i32');
          // Keep one write view until scoring. The only Python calls in a
          // trial are setup and finish. Refresh if the heap grows.
          array=h.getBuffer('f64');
          return {
            values,times,
            log(i,row,qpos){
              if(!array.data.byteLength){array.release();array=h.getBuffer('f64')}
              const at=i*(139+qpos.length-29);
              array.data.set(row,at);
              if(qpos.length>29)array.data.set(qpos.subarray(29),at+139);
            },
            finish(n){return JSON.parse(finish(n))},
            async rhythm(n){
              await py.loadPackage(['scipy'],{checkIntegrity:true,messageCallback:()=>{}});
              const evaluate=py.globals.get('rhythm');
              try{return JSON.parse(evaluate(n))}finally{evaluate.destroy()}
            },
            release(){array.release();h.destroy()}
          };
        }catch(e){array?.release();h.destroy();throw e}
      }
      const build=py.runPython('sys.version.split()[0]+" · NumPy "+np.__version__');
      return {inputs,texts,build};
    });
}
