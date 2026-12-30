import {entered,invoke} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {files,revision} from './digests.js';
import {sensor} from './sensor.js';
import {world} from './world.js';

const path='https://github.com/DrErwin/heuristic-jepa-3d/blob/'+revision+'/';
export const source=path+'mj_demo/policy_color_3kb.py';
export const report=path+'results/mj_color_3kb_results.json';
async function resources(signal){
  const reads=Object.entries(files).map(async([name,sha])=>{
    const response=await fetch(new URL(name,import.meta.url),{signal});
    if(!response.ok)throw Error(name+' HTTP '+response.status);
    const bytes=await verified(new Uint8Array(await response.arrayBuffer()),sha);
    return [name,bytes];
  });
  return Object.fromEntries(await Promise.all(reads));
}
export async function controller(mj,signal){
  const [py,assets]=await Promise.all([
    runtime(['numpy','opencv-python','scipy','pillow']),resources(signal)
  ]);
  signal.throwIfAborted();
  const stream=new Blob([assets['sensor.bin']]).stream().pipeThrough(new DecompressionStream('gzip'));
  const camera=await sensor(await new Response(stream).arrayBuffer());
  const textures=Object.fromEntries(Object.entries(assets).filter(([key])=>key.endsWith('.png')));
  const sim=world(mj,camera,textures);
  const decode=k=>new TextDecoder('utf-8',{fatal:true}).decode(assets[k]);
  py.FS.mkdir('/mj_demo');
  for(const [name,bytes] of Object.entries(assets)){
    if(name.endsWith('.py')&&name!=='bridge.py')py.FS.writeFile('/mj_demo/'+name,bytes);
  }
  globalThis.j3_model=sim.reset;
  globalThis.j3_camera=sim.camera;
  globalThis.j3_solve=sim.step;
  py.runPython(decode('bridge.py'));
  const reset=py.globals.get('reset'),advance=py.globals.get('advance');
  return {
    raw:decode('policy_color_3kb.py'),sim,
    reset(seed,validate=false){reset(seed,validate)},
    next(){
      const row=JSON.parse(invoke('resume',()=>advance()));
      if(typeof row==='boolean')return row;
      const [kind,no,span,p,lines,paths]=row;
      for(const path of paths)entered(path);
      return {kind,no,span,p,lines};
    },
    dispose(){
      reset.destroy();advance.destroy();sim.dispose();
      delete globalThis.j3_model;delete globalThis.j3_camera;delete globalThis.j3_solve;
    }
  };
}
