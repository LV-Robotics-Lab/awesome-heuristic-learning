// Pure transform tests for the illustrative 20-angle view. No WebGL required.
import assert from 'node:assert/strict';
import {skeleton} from '../../docs/lab/emg/hand.js';
const hand=skeleton();
function locations(q,side='right'){
  hand.apply(q,side);
  return [...hand.joints,...hand.tips].map(n=>n.matrixWorld.elements.slice(12,15));
}
const norm=(x,y)=>Math.hypot(...x.map((v,k)=>v-y[k]));
const zero=Array(20).fill(0),rest=locations(zero);
assert.equal(rest.length,25);
assert(rest[20][0]>rest[21][0] && rest[21][0]>rest[24][0]);
assert(rest[22][1]>rest[21][1] && rest[23][1]>rest[24][1]);
for(let j=0;j<20;j++){
  const f=Math.floor(j/4),k=j%4;
  const q=zero.map((_,i)=>i===j?.25:0);
  const a=locations(q),b=locations(q,'left');
  for(let m=0;m<25;m++){
    assert(norm(a[m],[-b[m][0],b[m][1],b[m][2]])<1e-12);
    const sameDigit=m>=20?m-20===f:Math.floor(m/4)===f;
    if(!sameDigit||m<=j)assert(norm(a[m],rest[m])<1e-12);
  }
  // Positive finger flexion approaches the palm, AA moves toward the thumb.
  // Thumb opposition moves inward, AA lowers its palmar elevation.
  const tip=a[20+f],before=rest[20+f];
  assert(norm(tip,before)>3);
  if(f>0)assert(k?tip[2]>before[2]:tip[0]>before[0]);
  else assert(k===1?tip[2]<before[2]:tip[0]<before[0]);
}
for(let t=0;t<101;t++){
  const a=locations(zero.map((_,j)=>Math.sin(t*.17+j*.22)*.95));
  for(let f=0;f<5;f++){
    const chain=[1+4*f,2+4*f,3+4*f,20+f];
    for(let k=1;k<4;k++){
      const i=chain[k-1],j=chain[k];
      assert(Math.abs(norm(a[i],a[j])-norm(rest[i],rest[j]))<1e-10);
    }
  }
}
console.log('20 independent joints, hand reflection and 1,515 segment-length checks passed.');
