// SPDX-License-Identifier: GPL-3.0-only
// Read the published signed little-endian weights independently of the incremental C++ cache.
// Cell numbering follows ChessSense evaluation/pairs.h. All accumulations use White's viewpoint.
const flip = id => (id < 384 ? id + 384 : id - 384) ^ 56;
const valid = id => id % 384 >= 64 || (id % 64 >= 8 && id % 64 < 56);
const values = [200,600,600,1000,1800,0], phases = [0,1,1,2,4,0];

export function tableProbe(bytes) {
  const v = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (v.byteLength!==668152 || v.getUint32(0,true)!==0x32305343 || v.getUint32(4,true)!==0)
    throw Error('ChessSense table header');
  const map = new Int32Array(768*768);
  let count = 384;
  for (let a=0;a<768;a++) for (let b=a+1;b<768;b++) {
    if (!valid(a) || !valid(b)) continue;
    const i = a*768+b, x = flip(a), y = flip(b), j = Math.min(x,y)*768 + Math.max(x,y);
    if (i<j) { ++count; map[i] = count; map[j] = -count; }
  }
  if (count !== 384+135056) throw Error('ChessSense pair layout');
  return (fen, details=false) => {
    const ids = [], cells = [];
    let base=0, phase=0, mg=0, eg=0;
    const board = fen.split(' ')[0].split('/').reverse();
    for (const [rank,row] of board.entries()) {
      let file = 0;
      for (const p of row) {
        if (Number(p)) { file += Number(p); continue; }
        const index = 'PNBRQKpnbrqk'.indexOf(p);
        if (index<0 || file>7) throw Error('ChessSense piece encoding');
        ids.push(index*64 + rank*8 + file++);
        base += values[index%6]*(index<6?1:-1);
        phase += phases[index%6];
      }
      if (file!==8) throw Error('ChessSense rank');
    }
    function add(signedCell, a, b) {
      if (!signedCell) return;
      const sign = Math.sign(signedCell), index = Math.abs(signedCell)-1;
      const offset = 8+index*4, m = sign*v.getInt16(offset,true), e = sign*v.getInt16(offset+2,true);
      mg += m; eg += e;
      if (details) cells.push({a,b,index,sign,offset,mg:m,eg:e});
    }
    ids.sort((x,y)=>x-y);
    for (const [i,a] of ids.entries()) {
      add(a<384 ? a+1 : -(flip(a)+1),a,a);
      for (let j=i+1;j<ids.length;j++) add(map[a*768+ids[j]],a,ids[j]);
    }
    return {base, phase:Math.min(phase,24), square:[mg,eg], cells};
  };
}
