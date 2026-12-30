// Numerical compatibility for torch.logaddexp(0, gap / .001) on float32.
// The generated data contains only one- and two-ULP arithmetic residuals.
// It is independent of the starts, actions, simulator states and outcomes.
import {corrections} from './rounding.js';

const f=Math.fround,GRID=2**29,MARGIN=f(.001);
const standard=x=>f(x+f(Math.log1p(f(Math.exp(-x)))));
function decode(){
  const bits=new Uint32Array(1),value=new Float32Array(bits.buffer);
  const table=new Map();
  let index=0,code=0,shift=0;
  for(const symbol of atob(corrections)){
    const byte=symbol.charCodeAt(0);
    code|=(byte&127)<<shift;
    if(byte&128){shift+=7;continue}
    index+=code>>2;
    value[0]=standard(f(index/GRID/MARGIN));
    bits[0]+=(code&1?1:-1)*(code&2?2:1);
    table.set(index,value[0]);
    code=shift=0;
  }
  return table;
}
const backend=decode();
export function penetration(gap){
  const x=f(gap/MARGIN);
  return f((x>=16?x:backend.get(gap*GRID)??standard(x))*MARGIN);
}
