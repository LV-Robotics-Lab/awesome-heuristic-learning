// Adapted from CyberStudio by CyberOrigin, rig.py and inhand.py (Apache-2.0).
// Restore the exact STL files passed to MuJoCo. No poses are stored here.
import {verified} from '../upstream.js';
import pin from './pin.js';

export async function unpack(bytes,name){
  const hashes=pin[name];
  if(bytes[0]===31&&bytes[1]===139){
    await verified(bytes,hashes.compressed);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return verified(bytes,hashes.plain);
}
async function asset(name,signal){
  const url=new URL(name+'.bin?v='+pin[name].compressed.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('CyberDex '+name+' HTTP '+r.status);
  return unpack(new Uint8Array(await r.arrayBuffer()),name);
}
export async function restore([program,hand]){
  const config=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(program));
  const rows=Object.entries(config.meshes);
  const all=new Uint8Array(rows.reduce((sum,[,[,,n]])=>sum+84+50*n,0));
  let offset=0;
  const files={};
  for(const [filename,[start,n,faces]]of rows){
    const points=hand.subarray(start,start+12*n);
    const ids=new Uint16Array(hand.buffer,hand.byteOffset+start+12*n,3*faces);
    const raw=all.subarray(offset,offset+84+50*faces);
    new DataView(raw.buffer,raw.byteOffset).setUint32(80,faces,true);
    for(let j=0,k=96;j<ids.length;j+=3,k+=50){
      for(let v=0;v<3;v++){
        const a=12*ids[j+v];
        raw.set(points.subarray(a,a+12),k+12*v);
      }
    }
    files[filename]=raw;
    offset+=raw.length;
  }
  await verified(all,config.stl);
  return {config,files};
}
let cached;
export async function assets(signal){
  if(!cached)cached=await restore(await Promise.all(['program','hand'].map(n=>asset(n,signal))));
  signal?.throwIfAborted();
  return cached;
}
