import {perception} from '../../docs/lab/pochen-jepa/random.js';
import {sums} from '../../docs/lab/pochen-jepa/probes.js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const read=file=>readFileSync(new URL('../../docs/lab/pochen-jepa/'+file,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const bin=read('noise.wasm');
assert.equal(sha(bin),sums['noise.wasm']);
const mod=await WebAssembly.compile(bin);
const rows=JSON.parse(readFileSync(process.argv[2]));
const pixels=new Uint8Array(230400).map((_,i)=>i%256);
let count=0;
for(const [key,[task,expected]] of Object.entries(rows)){
  const starts=JSON.parse(gunzipSync(read(task+'-starts.bin')));
  const [seed,,,,pcg]=starts[key];
  const camera=perception(mod,seed,pcg,key.startsWith('perturbed-'));
  for(const [light,digest] of expected){
    assert.deepEqual(camera.lighting(),light);
    assert.equal(sha(camera.noise(pixels)),digest,key+' #'+count);
    count++;
  }
}
console.log('Matched seeded lights, noise and clipping for',count,'full-size frames');
