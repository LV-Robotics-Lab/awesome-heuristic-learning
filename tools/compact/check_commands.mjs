import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {classify} from '../../docs/lab/commands/model.js';
import {inputs} from '../../docs/lab/commands/inputs.js';
const digest=x=>createHash('sha256').update(x).digest('hex');
function predict(data){
  const x=new Int16Array(data.buffer,data.byteOffset,data.length/2);
  const s={};
  for(const _ of classify(x,s)){}
  return s.result;
}
for(const [i,r] of inputs.examples.entries()){
  const wav=read(new URL('../../docs/lab/commands/'+inputs.labels[i%12]+(i>=12?'-miss':'')+'.wav',import.meta.url));
  assert.equal(digest(wav),r.sha);
  assert.equal(wav.toString('ascii',36,40),'data');
  assert.equal(predict(wav.subarray(44)),r.expected);
}
console.log('24 clips match');
if(process.argv[2]){
  const pcm=read(process.argv[2]+'/pcm.bin'),pred=[],labels=read(process.argv[2]+'/labels.bin');
  assert.equal(digest(labels),labels.length===6835?'e84ebfbc8d11fca963a3e10265860aee64208f06bad4608bb952cfe5373333c5':
    'ff5d20445476f932b5299cd1359ad9c90a62807a102a04ba4fe241b263da3b5a');
  let delta=0;
  for(let i=0;i<pcm.length;){
    const next=i+2+2*pcm.readUInt16LE(i);
    const p=predict(pcm.subarray(i+2,next));
    if(p!==labels[pred.length])delta++;
    pred.push(p);i=next;
  }
  console.log(pred.length,'clips',delta,'differences',digest(Uint8Array.from(pred)));
  assert.equal(delta,0);
  assert.equal(digest(Uint8Array.from(pred)),digest(labels));
}
