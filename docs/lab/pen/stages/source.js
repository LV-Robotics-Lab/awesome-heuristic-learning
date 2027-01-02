import {original,verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {startIndex} from './options.js?v=paired';
import {releases} from '../reach/source.js';
const decoder=new TextDecoder('utf-8',{fatal:true});
async function file(path,hash,signal,zip=false){
  const r=await fetch(new URL(path+'?v='+hash.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Pen input HTTP '+r.status);
  const content=zip?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await content.arrayBuffer(),hash);
}
export async function starts(signal,paired=false){
  const official=paired?await releases(signal):null;
  const bytes=await file('starts.bin','861053d1dcd3dc181d17e339b23c0a8ba2a58caf4606a7c54a65b9c3877a1e7b',signal,true);
  if(bytes.byteLength!==2688*13*8)throw Error('Unexpected release count');
  const rows=new DataView(bytes);
  return (cfg,seed)=>{
    const k=startIndex(cfg,seed);
    if(k===-1)throw Error('Seed unavailable for this comparison');
    if(k>=2688)return official({first:88000000,n:1024,wide:false},seed);
    const row=Array.from({length:13},(_,j)=>rows.getFloat64(8*(13*k+j),true));
    return {q:row.slice(0,7),eye:row.slice(7)};
  };
}
async function fetchCode(cfg,signal){
  const {key,digest,repo,sha,path,size}=cfg;
  const name=key==='spin'?'josephi-spin.py.txt':path.split('/').pop()+'.txt';
  const bytes=key==='hold'?await file('hold.bin',digest,signal)
    :await original({repo,sha,path,digest,signal,file:name,timeout:15000});
  if(bytes.byteLength!==size)throw Error('Submission length mismatch');
  return decoder.decode(bytes);
}
export async function interpreter(signal){
  const [py,bridge]=await Promise.all([runtime([]),
    file('instrument.py.txt','6505fb95ae2532a068e03ece08434b2ffc624c4071e2f7f0991f0ce4a23d5a56',signal)]);
  signal.throwIfAborted();
  py.runPython(decoder.decode(bridge));
  const install=py.globals.get('install'),begin=py.globals.get('begin'),resume=py.globals.get('resume');
  const cached=new Map();
  return {version:py.runPython('__import__("sys").version.split()[0]'),
    async open(cfg){
      if(!cached.has(cfg.key))cached.set(cfg.key,await fetchCode(cfg,signal));
      const raw=cached.get(cfg.key);
      const info=JSON.parse(install(raw,cfg.key));
      return {raw,...info,start:e=>begin(JSON.stringify(e)),resume:()=>{
        const row=resume();return row?JSON.parse(row):null;
      }};
    }};
}
