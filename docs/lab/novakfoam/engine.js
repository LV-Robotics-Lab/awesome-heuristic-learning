import {bindLine} from './source-map.js';
import {runtime} from '../jepa2265/source.js';
import {text} from '../novak101/sources.js';
import {physics} from './models.js';
import {asset,sources} from './assets.js';

export const init=(signal,opts)=>simulateFoam(signal,{physics,sources,asset,bindLine,dir:'/novakfoam/'},opts);
export async function simulateFoam(signal,{physics,sources,asset,bindLine,dir},{fast=true,armDot=true,review=false}={}){
  const [files,shim,stops,py,backend]=await Promise.all([
    sources(signal),asset('mujoco.py',signal),asset('stops.py',signal),
    runtime(['numpy','opencv-python']),physics(signal,{fast,armDot})
  ]);
  py.FS.mkdirTree(dir+'model');
  for(const [path,f] of Object.entries(files))py.FS.writeFile(dir+path,f.text);
  py.FS.writeFile(dir+'mujoco.py',shim);
  py.registerJsModule('foam_host',backend.host);
  py.runPython(text(stops));
  const bare=py.globals.get('simulate');
  const versions=JSON.parse(py.runPython('packet([sys.version.split()[0], np.__version__, cv2.__version__])'));
  const info={versions,accelerated:backend.accelerated};
  async function simulate(seed){
    const opts=await backend.prepare(seed);
    const result=JSON.parse(bare(JSON.stringify(opts)));
    return {result,steps:backend.step,samples:opts.samples};
  }


  const fn=py.globals.get('run');
  info.live=!review&&typeof WebAssembly.Suspending==='function'&&
    typeof WebAssembly.promising==='function'&&typeof fn.callPromising==='function';
  let chain=Promise.resolve();
  function read(v,record=true){
    const e=bindLine(JSON.parse(v));
    if(!record)return e;
    if(e.kind==='model'){
      e.scene=backend.scene;
      Object.assign(e,backend.setup());
    }else if(e.kind==='exposure'||e.kind==='colors'||e.kind==='fit'){
      e.pixels=backend.mask;
      if(!e.pixels?.length)throw Error('Missing observed pixels');
    }else if(e.substeps){
      e.pose=backend.sample();
      e.contacts=backend.contacts();
    }
    return e;
  }
  async function begin(c){
    await chain;
    return [JSON.stringify(await backend.prepare(c.seed))];
  }
  async function collect(c,emit,record){
    const args=await begin(c);
    globalThis.foamCollect=msg=>emit(read(msg,record));
    try{emit(read(fn(...args,false),record))}
    finally{delete globalThis.foamCollect}
  }
  async function run(c,record){
    if(!info.live){
      const rows=[];
      await collect(c,e=>rows.push(e),record);
      return rows.values();
    }
    const args=await begin(c);
    let active=true,started=false,ok,bad,gate;
    return {
      next(){
        return new Promise((accept,reject)=>{
          ok=accept;bad=reject;
          if(started){
            if(!gate)return bad(Error('Missing Python continuation'));
            const release=gate;
            gate=null;release(true);return;
          }
          started=true;
          chain=chain.then(async()=>{
            if(!active)return;
            globalThis.foamGate=msg=>new Promise(resume=>{
              gate=resume;
              ok({done:false,value:read(msg,record)});
            });
            try{
              const end=await fn.callPromising(...args,true);
              if(active)ok({done:false,value:read(end,record)});
            }catch(err){if(active)bad(err)}
            finally{gate=null;delete globalThis.foamGate}
          });
        });
      },
      return(){active=false;gate?.(false);return {done:true}}
    };
  }
  return {info,simulate,run,collect};
}
