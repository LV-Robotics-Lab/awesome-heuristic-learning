import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {classifier} from '../../docs/lab/strokesum/engine.mjs';

const bytes=path=>readFileSync(new URL(path,import.meta.url));
const report=JSON.parse(bytes('test.json'));
const idx=(name,header)=>gunzipSync(readFileSync(process.argv[2]+'/t10k-'+name+'-ubyte.gz')).subarray(header);
const images=idx('images-idx3',16),labels=idx('labels-idx1',8);
console.time('setup');
const predict=classifier();console.timeEnd('setup');
const out=labels.map((_,i)=>predict(images.subarray(i*784,(i+1)*784)));
const count=out.reduce((a,b,i)=>a+(b===labels[i]),0);
const hash=createHash('sha256').update(out).digest('hex');
console.log(count,hash,out.slice(0,20));
assert.equal(count,report.correct);
assert.equal(hash,report.predictions_sha256);
import {run,setup,code,positions} from '../../docs/lab/strokesum/engine.mjs';
import {writeFileSync} from 'node:fs';

const repo='../../docs/lab/strokesum/';
const positionsMap=positions(bytes(repo+'engine.mjs').toString());
const config=setup();
assert.equal(createHash('sha256').update(Buffer.from(code,'hex')).digest('hex'),report.sha256);
for(let i=0;i<20;i++){
  const trace=Array.from(run(images.subarray(i*784,(i+1)*784),config));
  assert.equal(trace.length,30);
  assert.equal(trace.at(-1).digit,out[i]);
  assert(trace.every(x=>positionsMap[x.tag]&&x.calls.length));
}
const data={'images.bin':images.subarray(0,784*20),'labels.json':Buffer.from('['+[...labels.subarray(0,20)].join(', ')+']\n')};
for(const [name,value] of Object.entries(data)){
  if(process.argv.includes('--write'))writeFileSync(new URL(repo+name,import.meta.url),value);
  assert.deepEqual(value,bytes(repo+name));
}
console.log('20 traces matched. No image filtering.');
