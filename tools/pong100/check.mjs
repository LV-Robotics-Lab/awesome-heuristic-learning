import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {archive} from '../../docs/lab/pong100/archive.js';
import {decide,observation} from '../../docs/lab/pong100/policy.js';
const read=p=>readFileSync(new URL(p,import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
const tape=gunzipSync(read('../../docs/lab/pong100/observations.bin')),refs=JSON.parse(read('reference.json'));
assert.equal(hash(tape),archive.digest);assert.equal(tape.length,7*archive.frames);
assert.deepEqual([...new Set(archive.versions)],Object.keys(refs).map(Number));
let total=0;
for(const k of new Set(archive.versions)){
  const acts=new Uint8Array(archive.frames);
  let different=0;
  for(let i=0;i<acts.length;i++){
    acts[i]=decide(observation(tape,i),k).action;
    if(acts[i]!==tape[7*i+6])different++;
  }
  assert.equal(hash(acts),refs[k].digest,'Archive '+k);
  assert.equal(different,refs[k].different);
  if(k===81)assert.equal(different,0);
  total+=acts.length;
}
console.log(total,'actions agree with Python.',archive.frames,'match the recorded final policy.');
