// Lossless decoding only. The payload is one empty MuJoCo scene, with no
// trajectories or stored actions. See tools/mj315/compact.py for the encoder.
export function decode(payload,meta) {
  const src = new Uint8Array(payload);
  const {size,bounds,vertex,vertices,nodes,trees,child,leaf,face} = meta;
  const n = size-nodes*48;
  if(src.length!==size+vertices*24) throw Error('Incomplete MuJoCo model');
  // Align the double-precision boxes while leaving the MJB bytes intact.
  const offset = (8-bounds%8)%8;
  const bytes = new Uint8Array(size+offset).subarray(offset);
  bytes.set(src.subarray(0,bounds));
  bytes.set(src.subarray(bounds,n),bounds+nodes*48);
  let cursor = n;
  function restore(values) {
    const raw = new Uint8Array(values.buffer,values.byteOffset,values.byteLength);
    for(let j=0;j<8;j++)for(let k=j;k<raw.length;k+=8)raw[k]^=src[cursor++];
  }
  const v = Float64Array.from(new Float32Array(bytes.slice(vertex,vertex+vertices*12).buffer));
  restore(v);
  const boxes = new Float64Array(bytes.buffer,offset+bounds,nodes*6);
  const children = new Int32Array(bytes.buffer,offset+child,nodes*2);
  const ids = new Int32Array(bytes.buffer,offset+leaf,nodes);
  const view = new DataView(bytes.buffer,offset);
  // Recreate the mesh bounding boxes from leaves to root, mesh by mesh.
  for(const [start,count,va,fa] of trees) {
    for(let i=start+count-1;i>=start;i--) {
      const at = i*6;
      if(ids[i]>=0) {
        const pos = face+12*(fa+ids[i]);
        const a = 3*(va+view.getInt32(pos,true)), b = 3*(va+view.getInt32(pos+4,true));
        const c = 3*(va+view.getInt32(pos+8,true));
        for(let j=0;j<3;j++) {
          boxes[at+j] = Math.min(v[a+j],v[b+j],v[c+j]);
          boxes[at+j+3] = Math.max(v[a+j],v[b+j],v[c+j]);
        }
      } else {
        const a = 6*(start+children[2*i]), b = 6*(start+children[2*i+1]);
        for(let j=0;j<3;j++) {
          boxes[at+j] = Math.min(boxes[a+j],boxes[b+j]);
          boxes[at+j+3] = Math.max(boxes[a+j+3],boxes[b+j+3]);
        }
      }
    }
  }
  for(let i=0;i<boxes.length;i+=6) for(let j=i;j<i+3;j++){
    const low = boxes[j], high = boxes[j+3];
    boxes[j] = (high+low)*.5;
    boxes[j+3] = (high-low)*.5;
  }
  restore(boxes);
  return bytes;
}
