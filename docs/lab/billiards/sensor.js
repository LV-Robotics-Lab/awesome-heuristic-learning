import {verified} from '../upstream.js';

// Reconstruct the exact bytes of one native camera observation. The archive
// holds no actions, simulated trajectories, posterior labels or ball centers.
const unpack=bytes=>new Response(new Blob([bytes]).stream()
  .pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
export async function camera(index,bytes){
  const bg=new Uint8Array(await unpack(bytes.subarray(0,index.base)));
  if(bg.length!==1000*500*3)throw Error('Unexpected RGB dimensions');
  return async(group,seed)=>{
    const which=index.groups.indexOf(group),row=index.rows[seed-index.first];
    if(which<0||!row)throw Error('No camera observation for this layout');
    const pixels=bg.slice();
    const buffer=await unpack(bytes.subarray(row[0],row[0]+row[1]));
    const view=new DataView(buffer);
    let p=0;
    for(let g=0;g<=which;g++){
      const n=view.getUint32(p,true);p+=4;
      if(g===0||g===which){
        let where=0,q=p+4*n;
        for(let i=0;i<n;i++){
          where+=3*view.getUint32(p+4*i,true);
          for(let k=0;k<3;k++)pixels[where+k]^=view.getUint8(q++);
        }
      }
      p+=7*n;
    }
    await verified(pixels,row[2+which]);
    return pixels;
  };
}
