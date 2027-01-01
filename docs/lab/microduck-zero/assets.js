import {verified} from '../upstream.js';
import {release} from './pin.js';

export const project='https://github.com/nicklelu/MicroduckZero-Lab';
export const tree=project+'/blob/'+release.pin+'/';
export const pollen='1e79c29c97d8b38aee9eefde77a545860ba7658e';
export const terms='https://github.com/pollen-robotics/microduck_rl/blob/'+pollen+'/README.md#license';
export const directory='src/mjlab_microduck/robot/microduck/assets/';
export const fileLink='https://github.com/pollen-robotics/microduck_rl/tree/'+pollen+'/'+directory;
export const core=['leg.stl','power_support.stl','sole_left.stl','sole_right.stl'];
export const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

export async function part(key,signal,entry=release.parts[key]){
  const res=await fetch(new URL(key+'.bin?v='+entry.sha.slice(0,16),import.meta.url),{signal});
  if(!res.ok)throw Error(key+' · HTTP '+res.status);
  const data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(data.byteLength!==entry.size)throw Error(key+' · size mismatch');
  return verified(data,entry.sha);
}

export async function program(signal){
  const {texts,sites}=JSON.parse(decode(await part('source',signal)));
  await Promise.all(Object.entries(release.files).map(([name,sha])=>
    verified(new TextEncoder().encode(texts[name]),sha)));
  return {texts,sites};
}

export const hashes=texts=>Object.fromEntries(
  texts['model/assets.sha256'].trim().split(/\r?\n/).map(line=>line.trim().split(/\s+/).reverse())
);

// Keep the upstream hardware files in the open page only. The two public
// mirrors must yield the exact same bytes as the pinned official checksums.
export class Hardware {
  constructor(texts,signal){
    this.hash=hashes(texts);
    this.signal=signal;
    const scene=new DOMParser().parseFromString(texts['model/robot_walk.xml'],'application/xml');
    this.names=[...new Set([...scene.querySelectorAll('asset > mesh')].map(el=>el.getAttribute('file')))];
    if(this.names.length!==38 || !core.every(n=>this.names.includes(n)) ||
       !this.names.every(n=>this.hash[n]&&/^[A-Za-z0-9_.-]+\.stl$/.test(n))) throw Error('Unexpected STL list');
    this.meshes=new Map();
    this.manual=false;
  }
  get physical(){ return new Map(core.map(k=>[k,this.meshes.get(k)])); }
  get ready(){ return core.every(n=>this.meshes.has(n)); }
  get complete(){ return this.names.every(n=>this.meshes.has(n)); }

  async pick(files) {
    this.manual=true;
    const invalid=[];
    for (const f of files) {
      if(!this.names.includes(f.name) || this.meshes.has(f.name)) continue;
      try {
        if(f.size>20_000_000)throw Error('Size');
        this.meshes.set(f.name,await verified(await f.arrayBuffer(),this.hash[f.name]));
      } catch { invalid.push(f.name); }
    }
    return invalid;
  }

  async get(name){
    if(this.meshes.has(name))return;
    if(!this.names.includes(name))throw Error('Unexpected file');
    let last;
    for(const url of [
      'https://raw.githubusercontent.com/pollen-robotics/microduck_rl/'+pollen+'/'+directory+name,
      'https://cdn.jsdelivr.net/gh/pollen-robotics/microduck_rl@'+pollen+'/'+directory+name
    ]){
      if(this.signal.aborted)throw this.signal.reason;
      const timeout=new AbortController(),stop=()=>timeout.abort();
      this.signal.addEventListener('abort',stop,{once:true});
      const timer=setTimeout(stop,18000);
      try{
        const r=await fetch(url,{signal:timeout.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!r.ok)throw Error('HTTP '+r.status);
        this.meshes.set(name,await verified(await r.arrayBuffer(),this.hash[name]));
        return;
      } catch(e){last=e}
      finally {clearTimeout(timer);this.signal.removeEventListener('abort',stop)}
    }
    throw Error(name+' · '+last.message);
  }

  async fetch(names,progress) {
    const todo=names.filter(n=>!this.meshes.has(n));
    const job=async()=>{
      while(todo.length&&!this.signal.aborted&&!this.manual){
        const name=todo.shift();
        try { await this.get(name); progress?.(this.meshes.size); }
        catch(e) { todo.length=0; throw e }
      }
    };
    const states=await Promise.allSettled(Array.from({length:Math.min(todo.length,4)},job));
    const error=states.find(s=>s.status==='rejected');
    if(error)throw error.reason;
  }
}
