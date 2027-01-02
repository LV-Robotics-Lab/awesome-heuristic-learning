import {verify} from '../four-cv/assets.js';
const base='Trinkle23897/beating-neural-nets/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/';
const files='https://media.githubusercontent.com/media/'+base+'predictions/omni/';
const code='https://raw.githubusercontent.com/'+base;
export const upstream='https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/';
export const manifest={
  'episodes.zip':['https://raw.githubusercontent.com/brendenlake/omniglot/master/python/one-shot-classification/all_runs.zip','437c1eeab0af8484112e1b4cc0f3d541ec727f7c47b9b202da738af9dfd6c325'],
  'dictionary.npz':[files+'dictionary.npz','24d694146f4ee1cc6ce40b5a84f4b59245b3c81e01ece23f9838f415e13e5dc0'],
  'pred.npz':[files+'pred.npz','f32f6cb02e469555fb4cda19c69b88f25865592fa5201853c985213e9fb05940'],
  'encode.py':[code+'encode.py','321187a300aac7c65076b9a475e305d1f489350bc07421c9327e1a51bb320423'],
  'heads.py':[code+'heads.py','afae82bf356cd73cad51b1a0a9c4ce2e1cd126dd9eb11d87f0413b9919128e90'],
  'one_shot.py':[code+'one_shot.py','6486c2b35d55f564f0a34145acddc0588aae131a6b291a75b387077e1dfdbe96'],
  'support.gz':[new URL('./support.gz',import.meta.url),'7f09d25a9d3ec192a5eafb1199f7463fc0b1578431a28f923113de4b40875bd2']
};
async function inflate(data,format){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function load(name,signal){
  const [url,digest]=manifest[name];
  const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error(name+' · HTTP '+response.status);
  let bytes=new Uint8Array(await response.arrayBuffer());
  if(name==='support.gz'&&bytes[0]===31&&bytes[1]===139)bytes=await inflate(bytes,'gzip');
  return verify(bytes,digest);
}
export const two=i=>String(i+1).padStart(2,'0');
export async function episode(bytes){
  // Read only run01 from the digest-verified standard Omniglot archive.
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u16=i=>data.getUint16(i,true),u32=i=>data.getUint32(i,true);
  const decode=x=>new TextDecoder().decode(x);
  let entry=bytes.length-22;
  while(entry>=0&&u32(entry)!==0x06054b50)entry--;
  let off=u32(entry+16);
  const rows=new Map();
  while(u32(off)===0x02014b50){
    const n=u16(off+28),name=decode(bytes.subarray(off+46,off+46+n));
    const start=u32(off+42);
    const a=start+30+u16(start+26)+u16(start+28);
    if(name.startsWith('run01/'))rows.set(name.slice(6),bytes.subarray(a,a+u32(off+20)));
    off+=46+n+u16(off+30)+u16(off+32);
  }
  const read=key=>inflate(rows.get(key),'deflate-raw');
  const targets=decode(await read('class_labels.txt')).trim().split(/\r?\n/).map(s=>Number(s.slice(-6,-4))-1);
  const thumbnails=async kind=>{
    const images=[];
    for(let i=0;i<20;i++){
      const png=await read(kind+two(i)+'.png');
      const bitmap=await createImageBitmap(new Blob([png],{type:'image/png'}),{colorSpaceConversion:'none'});
      const canvas=document.createElement('canvas');canvas.width=canvas.height=105;
      const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
      const rgba=ctx.getImageData(0,0,105,105).data;
      images.push({canvas,pixels:Uint8Array.from({length:11025},(_,k)=>rgba[4*k])});
    }
    return images;
  };
  return {targets,training:await thumbnails('training/class'),tests:await thumbnails('test/item')};
}
