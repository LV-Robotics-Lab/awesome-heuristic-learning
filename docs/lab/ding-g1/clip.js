import {verified} from '../upstream.js';
import {spec} from './assets.js';
export const release='https://github.com/Darkness-hy/hl-g1-wbc/releases/download/v0.1.0/hl-g1-wbc-v0.1.0-models-and-clips.tar.gz';

// The C2 reference has separate usage terms. Accept only the exact release or its
// exact C2 file. Validate the compressed archive before examining any members.
export async function localClip(file){
  if(file.size>25e6||file.size<5e5)throw Error('File size');
  let b=await file.arrayBuffer();
  if(b.byteLength>1e6){
    await verified(b,spec.archiveHash);
    const data=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const field=(i,n)=>new TextDecoder().decode(data.subarray(i,i+n)).split('\0',1)[0].trim();
    b=null;
    for(let off=0;off+512<=data.length;){
      const name=field(off,100),n=parseInt(field(off+124,12),8);
      if(!name||!Number.isSafeInteger(n)||n<0||off+512+n>data.length)break;
      if(name==='assets/clips/'+spec.c2){
        b=data.slice(off+512,off+512+n).buffer;
        break;
      }
      off+=512+Math.ceil(n/512)*512;
    }
    if(!b)throw Error('Missing C2 file');
  }
  return new Uint8Array(await verified(b,spec.c2Hash));
}
