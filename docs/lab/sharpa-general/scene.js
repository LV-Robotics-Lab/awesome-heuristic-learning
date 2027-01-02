import {fixtures} from './fixtures.js';
import {loadFile} from '../sharpa/world.js';
import {exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';

export async function bundle(file,signature,signal){
  const r=await fetch(new URL(file+'.bin?v='+signature[1].slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Sharpa HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),...signature);
}

// Reconstruct the exact compiled model. BVH center/half-extent values use
// predictions from the two child bounds, plus bitwise residuals from pack.py.
function restore(data,[[boxes,ids,children,verts,faces],parts],start){
  const view=new DataView(data.buffer),scratch=new DataView(new ArrayBuffer(8));
  const int=i=>view.getInt32(i,true);
  function decode(offset,guess){
    scratch.setFloat64(0,guess,true);
    for(const i of [0,4])scratch.setInt32(i,scratch.getInt32(i,true)^int(offset+i),true);
    return scratch.getFloat64(0,true);
  }
  let pos=start;
  for(const [root,n,vert,nv,face] of parts){
    const xyz=new Float64Array(6*nv),bounds=new Float64Array(6*n);
    for(let i=0;i<nv;i++)for(let k=0;k<6;k++){
      xyz[i*6+k]=decode(pos,view.getFloat32(verts+12*(vert+i)+4*(k%3),true));
      pos+=8;
    }
    for(let i=n-1;i>=0;i--){
      const j=root+i,tri=int(ids+j*4),l=6*int(children+j*8),r=6*int(children+j*8+4);
      if(tri>=0){
        const f=faces+12*(face+tri),a=int(f)*6,b=int(f+4)*6,c=int(f+8)*6;
        for(let k=0;k<6;k++)bounds[i*6+k]=(k<3?Math.min:Math.max)(xyz[a+k],xyz[b+k],xyz[c+k]);
      }else{
        for(let k=0;k<6;k++)bounds[i*6+k]=(k<3?Math.min:Math.max)(bounds[l+k],bounds[r+k]);
      }
      for(let k=0;k<3;k++){
        const p=boxes+48*j+8*k,x=bounds[i*6+k],y=bounds[i*6+k+3];
        view.setFloat64(p,decode(p,(x+y)*.5),true);
        view.setFloat64(p+24,decode(p+24,(y-x)*.5),true);
      }
    }
  }
  if(pos!==data.length)throw Error('Bad bounds length');
  return data.subarray(0,start);
}

export async function scene(slot,signal,shared){
  const {header,vertices,model,pack}=fixtures[slot];
  const [buffer,raw]=await Promise.all([shared||loadFile('scene.bin',signal),bundle(slot,pack,signal)]);
  const base=new Uint8Array(buffer);
  const meta=JSON.parse(new TextDecoder().decode(raw.subarray(0,header)));
  const clouds=new Float64Array(raw.slice(header,header+vertices).buffer);
  const bytes=new Uint8Array(meta.rawSize),v=new DataView(raw.buffer);
  let i=header+vertices,j=0;
  while(i<raw.length){
    const off=v.getInt32(i,true),n=v.getUint32(i+4,true);i+=8;
    const a=off<0?raw.subarray(i,i+n):base.subarray(off,off+n);
    if(a.length!==n)throw Error('Incomplete object scene');
    bytes.set(a,j);j+=n;
    if(off<0)i+=n;
  }
  if(j!==bytes.length)throw Error('Invalid scene size');
  return {meta,clouds,model:await verified(restore(bytes,meta.bvh,model[0]),model[1])};
}
