// Permission to run the author's sources locally does not imply permission to mirror them.
// Accept exactly the reviewed bytes, whether fetched or selected locally. No archive extraction.
import {meta} from './manifest.js';
import {exact} from '../jepa2265/simulation.js';

const names=Object.keys(meta.files);
export const upstream=`https://github.com/${meta.repo}/tree/${meta.rev}/${meta.folder}`;

export async function sources(files){
  const blobs=new Map();
  if(files){
    for(const f of files){
      const name=names.find(n=>n.split('/').at(-1)===f.name);
      if(!name||blobs.has(name))throw Error('Choose only the seven listed files.');
      if(f.size!==meta.files[name][0])throw Error('Unexpected size for '+name);
      blobs.set(name,f);
    }
    for(const name of names)if(!blobs.has(name))throw Error('Missing '+name);
  }
  const raw=`https://raw.githubusercontent.com/${meta.repo}/${meta.rev}/${meta.folder}`;
  const cdn=`https://cdn.jsdelivr.net/gh/${meta.repo}@${meta.rev}/${meta.folder}`;
  async function read(name){
    const pair=meta.files[name];
    if(files)return exact(blobs.get(name).stream(),...pair);
    let reason='';
    for(const base of [raw,cdn]){
      try{
        const response=await fetch(base+name,{credentials:'omit',referrerPolicy:'no-referrer',
          redirect:'error',signal:AbortSignal.timeout(14000)});
        if(!response.ok||!response.body)throw Error('HTTP '+response.status);
        return await exact(response.body,...pair);
      }catch(err){reason=err.message}
    }
    throw Error(name+' · '+reason);
  }
  return Object.fromEntries(await Promise.all(names.map(async name=>[name,await read(name)])));
}
