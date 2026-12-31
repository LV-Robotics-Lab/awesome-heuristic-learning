import {verified} from '../upstream.js';
import {framesSHA,width,height,size} from './pin.js';
const base=new URL('./vbr/',import.meta.url);

async function asset(name,digest,signal){
  const r=await fetch(new URL(name,base),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Image HTTP '+r.status);
  return verified(new Uint8Array(await r.arrayBuffer()),digest);
}
async function decode(blob,out,k,signal){
  const img=await createImageBitmap(blob,{colorSpaceConversion:'none',imageOrientation:'none'});
  try{
    signal.throwIfAborted();
    if(img.width!==width||img.height!==height)throw Error('512 × 288 required');
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const rgba=ctx.getImageData(0,0,width,height).data;
    for(let i=0,j=k*size;i<rgba.length;i+=4){
      out[j++]=rgba[i];out[j++]=rgba[i+1];out[j++]=rgba[i+2];
    }
  }finally{img.close()}
}
export async function campus(signal,progress=()=>{}){
  const meta=JSON.parse(new TextDecoder().decode(await asset('frames.json',framesSHA,signal)));
  const pixels=new Uint8Array(meta.frames.length*size);
  for(const [k,f]of meta.frames.entries()){
    const raw=await asset(f.file,f.pngSha,signal);
    await decode(new Blob([raw],{type:'image/png'}),pixels,k,signal);
    await verified(pixels.subarray(k*size,k*size+size),f.rgbSha);
    progress(k+1,meta.frames.length);
  }
  return {pixels,frames:meta.frames,source:'vbr'};
}

export async function local(files,signal,progress=()=>{}){
  const sorted=Array.from(files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  if(sorted.length<2||sorted.length>48)throw Error('2–48 frames');
  if(new Set(sorted.map(f=>f.name)).size!==sorted.length)throw Error('Repeated names');
  const pixels=new Uint8Array(sorted.length*size);
  for(const [k,blob]of sorted.entries()){
    if(!['image/png','image/jpeg'].includes(blob.type)||blob.size>2_000_000)throw Error('PNG / JPEG · 2 MB');
    await decode(blob,pixels,k,signal);progress(k+1,sorted.length);
  }
  return {pixels,frames:sorted.map((f,i)=>({file:f.name,index:i})),source:'local'};
}
