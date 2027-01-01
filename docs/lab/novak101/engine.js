import {runtime} from '../jepa2265/source.js';
import {asset,text,inspected} from './sources.js';
import {physics} from './models.js';

export async function init(signal,bytes,{mesh=true,review=false,armDot=true,fast=true}={}){
  const [files,shim,stops,robot,py,backend]=await Promise.all([
    inspected(bytes,signal),asset('mujoco.py',signal),asset('stops.py',signal),
    asset('so101_new_calib_camera.xml',signal),runtime(['numpy','opencv-python','pillow']),
    physics(signal,{mesh,armDot,fast})
  ]);
  signal.throwIfAborted();
  const dir='/novak/';
  for(const part of ['model','v1','v2'])py.FS.mkdirTree(dir+part);
  for(const [path,f] of Object.entries(files))py.FS.writeFile(dir+path,f.text);
  py.FS.writeFile(dir+'calib_sim.json',files['v2/calib_sim.json'].text);
  py.FS.writeFile(dir+'model/so101_new_calib_camera.xml',robot);
  py.FS.writeFile(dir+'desk_tex.png',bytes['v2/desk_tex.png']);
  py.FS.writeFile(dir+'mujoco.py',shim);
  py.registerJsModule('novak_host',backend.host);
  py.runPython(text(stops));
  const fn=py.globals.get('run');
  const live=!review&&typeof WebAssembly.Suspending==='function'&&
    typeof WebAssembly.promising==='function'&&typeof fn.callPromising==='function';
  const versions=JSON.parse(py.runPython('packet([sys.version.split()[0], np.__version__, cv2.__version__])'));
  const info={live,versions,accelerated:backend.accelerated};
  const read=(v,record)=>backend.observe(JSON.parse(v),record);
  let chain=Promise.resolve();
  async function begin(c){
    await chain;
    const scene=await backend.prepare(c);
    return [c.geometry,c.program,c.seed,!!c.flip,scene];
  }
  async function collect(c,emit,record){
    const args=await begin(c);
    globalThis.novakCollect=msg=>emit(read(msg,record));
    try{emit(read(fn(...args,false),record))}
    finally{delete globalThis.novakCollect}
  }
  async function run(c,record){
    if(!live){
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
            globalThis.novakGate=msg=>new Promise(resume=>{
              gate=resume;
              ok({done:false,value:read(msg,record)});
            });
            try{
              const end=await fn.callPromising(...args,true);
              if(active)ok({done:false,value:read(end,record)});
            }catch(err){if(active)bad(err)}
            finally{gate=null;delete globalThis.novakGate}
          });
        });
      },
      return(){active=false;gate?.(false);return {done:true}}
    };
  }
  return {info,run,collect};
}
