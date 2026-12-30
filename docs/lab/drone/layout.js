import {data} from './starts.js';

export function start(seed){
  if(!Object.hasOwn(data.starts,seed))throw Error('Unknown LSY start');
  const bytes=Uint8Array.from(atob(data.starts[seed]),c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  if(bytes.byteLength!==272)throw Error('Malformed LSY start');
  let offset=0;
  const read=n=>Float32Array.from({length:n},()=>view.getFloat32((offset++)*4,true));
  return {pos:read(3),quat:read(4),gates:read(12),rotations:read(16),poles:read(12),
          mass:read(1)[0],J:read(9),inv:read(9),key:[view.getUint32(264,true),view.getUint32(268,true)]};
}
