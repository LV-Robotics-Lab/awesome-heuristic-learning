// Models and upstream source stay on their authors' hosts. Trust only pinned bytes.
import {verified} from '../upstream.js';
export const owner='sri299792458/perceptive-humanoid-locomotion';
export const osc='https://github.com/'+owner;
const base='https://leggedrobotics.github.io/watch-your-step/assets/sim/';
const live='https://rpm-lab-umn.github.io/perceptive-locomotion/assets/engine.zip?v=pace24';
const cc='https://registry.npmjs.org/browsercc/-/browsercc-0.1.1.tgz';
const dec=new TextDecoder('utf-8',{fatal:true});
export const decode=b=>dec.decode(b);
export const local=f=>new URL(f,import.meta.url);
export async function inflate(bytes,type='gzip'){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(type));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function urls(key,pins) {
  const gh=(name,rev,file)=>[
    'https://raw.githubusercontent.com/'+name+'/'+rev+'/'+file,
    'https://cdn.jsdelivr.net/gh/'+name+'@'+rev+'/'+file
  ];
  if(key==='engine.zip')return [live,...gh('RPM-lab-UMN/perceptive-locomotion',pins.rpm,'assets/engine.zip')];
  if(key==='bcc.tgz')return [cc];
  if(key.startsWith('assets/')) {
    const src=base+(key.endsWith('course.xml')?'scenes/':'')+key.slice(7);
    return [src,src+'?v='+pins.files[key].slice(0,12)];
  }
  return gh(owner,pins.rev,key);
}
async function obtain(key,sha,list,onProgress) {
  let reason;
  for(const url of list) {
    const ctrl=new AbortController(),alarm=setTimeout(()=>ctrl.abort(),key==='bcc.tgz'?120000:22000);
    try {
      const res=await fetch(url,{signal:ctrl.signal,credentials:'omit',cache:'force-cache',referrerPolicy:'no-referrer'});
      if(!res.ok)throw Error('HTTP '+res.status);
      if(!onProgress||!res.body)return new Uint8Array(await verified(await res.arrayBuffer(),sha));
      const reader=res.body.getReader(),chunks=[];
      let n=0;
      for(;;) {
        const {value,done}=await reader.read();if(done)break;
        chunks.push(value);n+=value.length;onProgress(n);
      }
      return new Uint8Array(await verified(await new Blob(chunks).arrayBuffer(),sha));
    } catch(err){reason=err}
    finally { clearTimeout(alarm) }
  }
  throw Error(key+' · '+reason?.message);
}

async function extract(bytes,pins) {
  // Both ZIP records in the pinned official archive have known compressed sizes.
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let at=0;at+30<bytes.length&&v.getUint32(at,true)===0x04034b50;) {
    const n=v.getUint32(at+18,true),len=v.getUint16(at+26,true),start=at+30+len+v.getUint16(at+28,true);
    const name=decode(bytes.subarray(at+30,at+30+len));
    if(name==='pace24.wasm'&&v.getUint16(at+8,true)===8){
      const bin=await inflate(bytes.subarray(start,start+n),'deflate-raw');
      return verified(bin,pins.files[name]);
    }
    at=start+n;
  }
  throw Error('No Pace24 in engine.zip');
}

export async function library() {
  const pins=await (await fetch(local('pins.json'))).json(),cache=new Map();
  const get=(key,progress)=>{
    if(!Object.hasOwn(pins.files,key))throw Error('Unpinned source '+key);
    if(!cache.has(key))cache.set(key,obtain(key,pins.files[key],urls(key,pins),progress).catch(err=>{
      cache.delete(key);throw err;
    }));
    return cache.get(key);
  };
  const source=async key=>decode(await get(key));
  async function texts(keys) {
    const files={};
    let next=0;
    await Promise.all(Array.from({length:5},async()=>{
      while(next<keys.length){const name=keys[next++];files[name]=await source(name)}
    }));
    return files;
  }
  return {get,source,texts,pins,
    official:async()=>extract(await get('engine.zip'),pins),
    model:async()=> {
      const [robot,terrain,scenes]=await Promise.all(['assets/robot.xml','assets/course.xml','assets/scenes.json'].map(source));
      return {robot:'<mujoco>'+robot+'</mujoco>',course:'<mujoco model="g1">'+robot+terrain+'</mujoco>',regions:JSON.parse(scenes)[0].regions};
    },
    mujoco:async()=>{
      const hash='0a30c4a9407b394efe857f794f46cb29c2993290ea2d7bae748599801040af0f';
      return inflate(await obtain('MuJoCo 3.16',hash,[local('../vendor/mj316/mujoco.bin')]));
    }
  };
}

export async function moduleFrom(body) {
  const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  try{return await import(url)}
  finally{URL.revokeObjectURL(url)}
}
