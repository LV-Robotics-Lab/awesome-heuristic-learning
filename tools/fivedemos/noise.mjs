// Compare the standard normal camera streams, including the tails.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {noise} from '../../docs/lab/ant/normal.js';
import {layouts} from '../../docs/lab/fivedemos/layouts.js';

const data=readFileSync(process.argv[2]);
const expected=new Float64Array(data.buffer,data.byteOffset,data.byteLength/8);
let n=0,exact=0,maxError=0,seeds=0;
for(const [key,digest] of Object.entries(layouts.hash)){
  const bytes=gunzipSync(readFileSync(new URL('../../docs/lab/fivedemos/layouts/'+key+'.bin',import.meta.url)));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
  for(const spec of JSON.parse(bytes)){
    const draw=noise(...spec.camera);
    seeds++;
    for(let i=0;i<4*1152;i++){
      const x=draw(),y=expected[n++];
      if(Object.is(x,y))exact++;
      else maxError=Math.max(maxError,Math.abs(x-y));
    }
  }
}
console.log({seeds,n,exact,maxError});
assert.equal(seeds,3024);
assert.equal(n,expected.length);
assert(maxError<=2e-15);
