// The gallery never accepts a URL or an unpinned file. ZIP paths, lengths and
// hashes are captured by archive.py. No installer or launcher is evaluated.
import {verified} from '../upstream.js';
const commit='5933bddd1261942bdd7af36b4813228f6747e1be',repo='zysilm/heuristic-learning-lab';
const file='sessions/panda_allegro_handwriting/20270101-165415-517bb5.zip';
export const link='https://github.com/'+repo+'/blob/'+commit+'/'+file;
export const home='https://github.com/'+repo+'/tree/'+commit+'/projects/panda_allegro_handwriting';
export const size=27363154;
const hash='ad9400820527fa8ff11634ff37e0eb881ebf13cd081bf68b128dbcc360895dbd';
const source='b214df86c186e7ce4b2a1f5bf2702037b917d177fcfebe7169e8bf962df361d1';
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function asset(path,signal) {
  const r=await fetch(new URL('./'+path,import.meta.url),{signal,credentials:'omit'});
  if(!r.ok)throw Error('Missing hand adapter '+path+' ('+r.status+')');
  return new Uint8Array(await r.arrayBuffer());
}
export async function verifiedZip(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length!==size)throw Error('Wrong session ZIP size');
  return verified(bytes,hash);
}
export async function download(signal,progress=()=>{}){
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+file,
    'https://api.github.com/repos/'+repo+'/contents/'+file+'?ref='+commit];
  let last;
  for(const [i,url] of urls.entries()){
    if(signal.aborted)throw signal.reason;
    const controller=new AbortController(),end=()=>controller.abort();
    signal.addEventListener('abort',end,{once:true});
    let timer;
    function reset(){clearTimeout(timer);timer=setTimeout(end, i?24000:9000)}
    try{
      reset();
      const r=await fetch(url,{headers:i?{Accept:'application/vnd.github.raw+json'}:{},
        credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,redirect:'error'});
      if(!r.ok)throw Error('GitHub HTTP '+r.status);
      const reader=r.body.getReader(),b=new Uint8Array(size);
      let n=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(n+value.length>size)throw Error('Unexpected archive length');
        b.set(value,n);n+=value.length;progress(n,size);reset();
      }
      if(n!==size)throw Error('Incomplete session ZIP');
      return await verifiedZip(b);
    }catch(e){last=e}
    finally{end();clearTimeout(timer);signal.removeEventListener('abort',end)}
  }
  throw last;
}

export async function unpack(bytes,signal){
  await verifiedZip(bytes);
  const manifest=JSON.parse(decode(await asset('archive.json',signal)));
  if(manifest.sha!==hash||manifest.entries['plain.py'].sha!==source||
     manifest.entries['round1/plain.py'].sha!=='7f4ff23afb4f10438d7cc4526673fba9a3b9fe4e1c1bbf189f4546a89c65bf42'||
     manifest.path!==file||manifest.rev!==commit||manifest.repo!==repo)throw Error('Source manifest changed');
  const allowed=new Set(['round1/plain.py','round1/packed.py','plain.py','freeze/nominal/policy.py','arena.py','metrics.py','quality.py',
    'dexcraft/scene.py','dexcraft/gen_pen.py',...Object.values(manifest.targets).map(t=>t.file)]);
  const zip=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),files={};
  for(const key of allowed){
    const {at,n,packed,sha,method}=manifest.entries[key];
    if(!Number.isSafeInteger(at)||n<1||n>256*1024||
       zip.getUint32(at,true)!==0x04034b50||zip.getUint16(at+8,true)!==method)throw Error('ZIP header mismatch');
    const start=at+30,len=zip.getUint16(at+26,true);
    if(decode(bytes.subarray(start,start+len))!=='work/'+key)throw Error('Unexpected file name');
    const data=start+len+zip.getUint16(at+28,true);
    let b=bytes.slice(data,data+packed);
    if(method===8){
      const reader=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      b=new Uint8Array(n);let count=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(count+value.length>n)throw Error('Unexpected member size');
        b.set(value,count);count+=value.length;
      }
      if(count!==n)throw Error('Truncated member');
    }else if(method!==0||b.length!==n)throw Error('ZIP method or size mismatch');
    await verified(b,sha);
    files[key]=key.endsWith('.png')?b:decode(b);
  }
  return {files,targets:manifest.targets};
}
