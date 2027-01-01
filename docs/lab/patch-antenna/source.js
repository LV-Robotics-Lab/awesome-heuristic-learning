import {meta} from './manifest.js';
import {exact} from '../jepa2265/simulation.js';

export const upstream=`https://github.com/${meta.repo}/blob/${meta.rev}/`;
export const names=Object.keys(meta.files);

// Only allow these four objects, including for local use. Never send local files to a server.
export async function sources(files){
  const blobs=new Map();
  if(files){
    for(const f of files){
      const name=names.find(n=>n.split('/').at(-1)===f.name);
      if(!name||blobs.has(name)||f.size!==meta.files[name][0])throw Error('File · '+f.name);
      blobs.set(name,f);
    }
    for(const name of names)if(!blobs.has(name))throw Error(name);
  }
  const raw=`https://raw.githubusercontent.com/${meta.repo}/${meta.rev}/`;
  const cdn=`https://cdn.jsdelivr.net/gh/${meta.repo}@${meta.rev}/`;
  async function read(name){
    const pair=meta.files[name];
    if(files)return exact(blobs.get(name).stream(),...pair);
    for(const base of [raw,cdn]){
      try{
        const response=await fetch(base+name,{credentials:'omit',referrerPolicy:'no-referrer',
          redirect:'error',signal:AbortSignal.timeout(18000)});
        if(!response.ok||!response.body)continue;
        return await exact(response.body,...pair);
      }catch{}
    }
    throw Error(name);
  }
  return Object.fromEntries(await Promise.all(names.map(async name=>[name,await read(name)])));
}
