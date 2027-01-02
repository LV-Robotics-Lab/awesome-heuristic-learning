import {manifest} from './inputs.js';
import {verified} from '../../upstream.js';
async function runtime(packages){
  return (await import('../../jepa2265/source.js')).runtime(packages);
}

const repo='zysilm/heuristic-learning-lab',sha='5933bddd1261942bdd7af36b4813228f6747e1be';
const zip='sessions/dex5s_pen_spinning/20270101-015726-7f2628.zip';
export const source='https://github.com/'+repo+'/blob/'+sha+'/'+zip;
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

export async function entry(bytes,file){
  const {path,size,packed,offset}=file;
  if(bytes.byteLength===31211984){
    await verified(bytes,manifest.archive);
    bytes=bytes.subarray(offset);
  }
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const start=30+view.getUint16(26,true),data=start+view.getUint16(28,true);
  if(view.getUint32(0,true)!==0x04034b50||view.getUint16(8,true)!==8||
      decode(bytes.subarray(30,start))!==path||data+packed>bytes.length)throw Error('Invalid ZIP entry');
  const body=bytes.subarray(data,data+packed);
  const plain=await new Response(new Response(body).body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  if(plain.byteLength!==size)throw Error('Invalid policy size');
  return decode(await verified(plain,file.sha));
}

async function download(file,signal){
  // Ask for the single compressed Python member. A server can also return the whole pinned archive.
  const range='bytes='+file.offset+'-'+(file.offset+file.packed+127);
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+zip,
    'https://api.github.com/repos/'+repo+'/contents/'+zip+'?ref='+sha];
  let error;
  for(const [i,url] of urls.entries()){
    signal.throwIfAborted();
    try{
      const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
        headers:i?{Range:range,Accept:'application/vnd.github.raw+json'}:{Range:range},
        credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('Session HTTP '+r.status);
      return await entry(new Uint8Array(await r.arrayBuffer()),file);
    }catch(e){error=e}
  }
  throw error;
}

async function file(path,hash,signal,gzip=false){
  const r=await fetch(new URL('./'+path+'?v='+hash.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Pen input HTTP '+r.status);
  const bytes=gzip?await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():await r.arrayBuffer();
  return verified(bytes,hash);
}

export async function programs(base,signal,init=runtime,archive){
  const part=manifest.entries[+base];
  const [py,text,observer,input]=await Promise.all([init(['numpy']),archive?entry(archive,part):download(part,signal),
    file('observer.py.txt',manifest.observer,signal),file('starts.bin',manifest.starts,signal,true)]);
  signal.throwIfAborted();
  py.runPython(decode(observer));
  const load=py.globals.get('load_program'),observe=py.globals.get('observe');
  load(text);load.destroy();
  const data=new DataView(input);
  return {raw:text,release(seed){
    const i=manifest.seeds.indexOf(+seed);
    if(i<0)throw Error('Unknown HL Lab start '+seed);
    const row=Array.from({length:13},(_,j)=>data.getFloat64(8*(i*13+j),true));
    return {q:row.slice(0,7),eye:row.slice(7)};
  },plan(eye){return JSON.parse(observe(JSON.stringify(eye),base))},destroy(){observe.destroy()}};
}
