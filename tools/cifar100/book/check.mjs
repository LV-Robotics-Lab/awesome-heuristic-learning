// One CPU thread, no GPU or image network. Compares the complete label stream,
// including errors, and never makes the reference labels available to predict().
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {unpack,machine,weightDigest,wasmDigest} from '../../../docs/lab/cifar100/book/core.js';
import {classify} from '../../../docs/lab/cifar100/book/predict.js';
const [checkout,archive,length='10000',log]=process.argv.slice(2);
assert(checkout&&archive,'node check.mjs BEATING_NEURAL_NETS CIFAR_100_BINARY [N] [NEW_LOG]');
const n=Number(length);
assert(Number.isInteger(n)&&n>0&&n<=10000);
if(log)assert(!existsSync(log),'Use a new file for the score log');
const base=join(checkout,'cifar100/no-imports');
const hash=x=>createHash('sha256').update(x).digest('hex');
const weights=readFileSync(join(base,'weights/rules'));
const wasm=readFileSync(new URL('../../../docs/lab/cifar100/book/vision.wasm',import.meta.url));
const data=readFileSync(join(archive,'test.bin'));
assert.equal(hash(weights),weightDigest);
assert.equal(hash(wasm),wasmDigest);
assert.equal(hash(data),'d8b1e6b7b3bee4020055f0699b111f60b1af1e262aeb93a0b659061746f8224a');
const table=gunzipSync(readFileSync(join(base,'results/predictions.csv.gz'))).toString('utf8').trim().split(/\r?\n/);
const rule=table.shift().split(',').indexOf('rules');
assert(rule>0);
const truth=new Uint8Array(10000),author=new Uint8Array(10000);
let count=0;
for(const line of table){
  const row=line.split(',');
  if(row[0]!=='test')continue;
  assert.equal(+row[1],count);
  truth[count]=data[count*3074+1];
  assert.equal(+row[2],truth[count]);
  author[count++]=+row[rule];
}
const published='8649b63df916bdd841c7a618a522ed38d9268b175be7f866e5d8eb772eeff5c6';
assert.equal(count,10000);
assert.equal(hash(author),published);
const m=await machine(wasm,unpack(weights));
const actual=new Uint8Array(n);
const start=performance.now();
let correct=0,errors=0;
function report(k){
  console.log(JSON.stringify({count:k,correct,mismatches:errors,sha256:hash(actual.subarray(0,k)),
    reference:hash(author.subarray(0,k)),elapsedSeconds:Math.round((performance.now()-start)/100)/10}));
}
console.log(JSON.stringify({engine:process.version,wasmDigest,weightDigest,inputs:n}));
for(let i=0;i<n;i++){
  const rgb=data.subarray(3074*i+2,3074*i+3074);
  const s=classify(m,rgb);
  actual[i]=s.best;
  if(s.best===truth[i])correct++;
  if(s.best!==author[i]){
    errors++;
    console.log(JSON.stringify({i,truth:truth[i],expected:author[i],received:s.best,
      margin:s.scores[s.best]-s.scores[author[i]]}));
  }
  if(log)appendFileSync(log,JSON.stringify({i,winner:s.best,scores:[...s.scores]})+'\n');
  if(i===0||i===35||(i+1)%100===0||i+1===n)report(i+1);
}
assert.equal(hash(actual),hash(author.subarray(0,n)));
if(n===10000)assert.equal(correct,7207);
