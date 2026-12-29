import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {catalog} from '../../docs/lab/cifar100/catalog.js';
import {unpack,prepare,inspect,apply,predict,wasm} from '../../docs/lab/cifar100/rules.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const inputs=gunzipSync(readFileSync(new URL('../../docs/lab/cifar100/inputs.bin',import.meta.url)));
const [root,cifar]=process.argv.slice(2);
assert.equal(hash(inputs),catalog.digest);
const test=readFileSync(cifar+'/test.bin');
assert.equal(hash(test),catalog.test);
assert(inputs.subarray(-3074*catalog.samples).equals(test.subarray(0,3074*catalog.samples)));
const binary=readFileSync(root+'/cifar100/no-imports/wasm/test.wasm');
assert.equal(hash(binary),catalog.wasm);
for(const [name,entry] of Object.entries(catalog.models)){
  const {offset,size,correct,prediction}=entry;
  const model=unpack(name,inputs.subarray(offset,offset+size)),answers=Buffer.alloc(10000);
  const run=name==='wasm42'?await wasm(binary,model.weights):null;
  let n=0;
  for(let i=0;i<10000;i++){
    const rgb=test.subarray(3074*i+2,3074*(i+1));
    answers[i]=predict(model,rgb);
    if(answers[i]===test[3074*i+1])n++;
    if(run){
      const s=prepare(model,rgb);
      for(let k=0;k<42;k++){
        const row=inspect(s,k);apply(s,row);
        if(i<catalog.samples||k===41){
          const {best,scores,votes}=run(rgb,k+1);
          assert.equal(row.vote,votes[k]);
          assert(s.scores.every((v,j)=>v===scores[j]));
          if(k===41)assert.equal(best,answers[i]);
        }
      }
    }
  }
  console.log(name,model.terms.length,n,correct,hash(answers)===prediction?'matches':'DIFFERS');
  assert.equal(n,correct);assert.equal(hash(answers),prediction);
}
