import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {revision,files} from './digests.js';
import {sensor} from './sensor.js';
import {world} from './world.js';

export const source='https://github.com/cooleryu/hl-jepa/blob/'+revision+'/policy.py';
async function resources(signal){
  return Object.fromEntries(await Promise.all(Object.entries(files).map(async([file,sha])=>{
    const response=await fetch(new URL(file,import.meta.url),{signal});
    if(!response.ok)throw Error(file+' HTTP '+response.status);
    return [file,await verified(new Uint8Array(await response.arrayBuffer()),sha)];
  })));
}
export async function controller(mj,signal){
  const [py,assets]=await Promise.all([runtime(['numpy']),resources(signal)]);
  signal.throwIfAborted();
  const zip=new Blob([assets['sensor.bin']]).stream().pipeThrough(new DecompressionStream('gzip'));
  const lens=await sensor(await new Response(zip).arrayBuffer());
  const sim=world(mj,lens);
  const text=k=>new TextDecoder('utf-8',{fatal:true}).decode(assets[k]);
  py.FS.mkdir('/hl');
  for(const file of ['arena.py','policy.py'])py.FS.writeFile('/hl/'+file,assets[file]);
  const exports=['model','reset','constants','solve','camera'];
  for(const name of exports)globalThis['hl_'+name]=sim[name];
  py.runPython(text('bridge.py'));
  const reset=py.globals.get('reset'),advance=py.globals.get('advance');
  return {
    sim,raw:text('policy.py'),
    reset(task,perturb,seed,validate=false){reset(task,perturb,seed,validate)},
    next(){
      const row=JSON.parse(advance());
      if(typeof row==='boolean')return row;
      const [kind,no,span,p,lines,paths]=row;
      for(const path of paths)entered(path);
      return {kind,no,span,p,lines};
    },
    dispose(){
      reset.destroy();advance.destroy();sim.dispose();
      for(const name of exports)delete globalThis['hl_'+name];
    }
  };
}
