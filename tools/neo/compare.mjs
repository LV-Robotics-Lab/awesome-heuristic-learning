// Usage: node tools/neo/compare.mjs /path/to/go-neo-mnist [optional Go table dump]
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parsePrograms,infer,revision} from '../../docs/lab/mnist/engine.js';
import {clearTable,tableBytes,foldedLines} from '../../docs/lab/mnist/fold.js';
import {CallLog} from '../../docs/lab/calls.js';
const base=process.argv[2];
if(!base)throw Error('Pass the pinned Go repository as the first argument');
function file(path,expected){
  const bytes=readFileSync(join(base,path));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
  return bytes;
}
file('classify.go','111bdf9c34c51d5a3f27e850850dfab7818982f1bffe425116ee449ec8318e5b');
const pred=file('testdata/numpy_pred.bin','acb4d3bee83103f9416531a1b8737912e84c85a869e3886db05356c930c6eae4');
const X=gunzipSync(file('testdata/t10k-images-idx3-ubyte.gz','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6')).subarray(16);
const Y=gunzipSync(file('testdata/t10k-labels-idx1-ubyte.gz','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6')).subarray(8);
assert.equal(X.length,784*10000);
assert.equal(Y.length,10000);
const text=process.env.MNIST_BENCH ? readFileSync(process.env.MNIST_BENCH,'utf8')
  : await fetch('https://raw.githubusercontent.com/'+revision).then(r=>r.text());
const [fft]=await parsePrograms(text);
const folded={...fft,folded:true};
const stop={},it=infer(stop,folded,X.subarray(0,784));
while(stop.terms!==12)assert.equal(it.next().done,false);
it.return();
const log=new CallLog();
function trace(pixels){
  const s={},iter=infer(s,folded,pixels),calls={},lines=[],length=foldedLines(folded).length;
  for(;;){
    const r=log.next(iter);
    if(r.done)break;
    const n=r.value.line;
    assert(n>=0&&n<length);
    lines.push(n);
    for(const {path,n:count} of log.calls??[]){
      const id=path.split(' › ').at(-1);
      calls[id]=(calls[id]??0)+count;
    }
  }
  return {s,calls,lines};
}
const first=trace(X.subarray(0,784)),second=trace(X.subarray(784,1568));
assert.equal(first.calls.addTerm,57);
assert.equal(second.calls.addTerm,undefined);
assert.equal(second.calls.addInk,28);
assert.deepEqual([...new Set(first.lines)],[0,1,2,3,4,5,6,7,8,9,10,11,12]);
assert.deepEqual([...new Set(second.lines)],[0,1,6,7,8,9,10,11,12]);
assert.notEqual(stop.table,first.s.table);
assert.equal(first.s.table,second.s.table);
assert.equal(first.s.table.byteLength,tableBytes);
if(process.argv[3]){
  const bytes=readFileSync(process.argv[3]);
  assert.equal(bytes.length,tableBytes);
  let error=0,scale=0;
  first.s.table.forEach((v,i)=>{
    const go=bytes.readDoubleLE(8*i);
    error=Math.max(error,Math.abs(v-go));
    scale=Math.max(scale,Math.abs(go));
  });
  console.log({elements:tableBytes/8,peakNormalizedError:error/scale});
  assert(error/scale<1e-13);
}
clearTable(folded);
assert.equal(trace(X.subarray(0,784)).calls.addTerm,57);
function compute(p,pixels){
  const state={};
  for(const _ of infer(state,p,pixels)){}
  return state;
}
let right=0,maxError=0;
for(let i=0;i<10000;i++){
  const pixels=X.subarray(784*i,784*i+784);
  const a=compute(fft,pixels),b=compute(folded,pixels);
  assert.equal(a.prediction,pred[i],'FFT #'+i);
  assert.equal(b.prediction,pred[i],'Table #'+i);
  assert.equal(b.ink,pixels.reduce((s,v)=>s+Number(v!==0),0));
  const peak=Math.max(...a.scores.map(Math.abs),1);
  for(let d=0;d<10;d++)maxError=Math.max(maxError,Math.abs(a.scores[d]-b.scores[d]/9072)/peak);
  right+=Number(b.prediction===Y[i]);
}
assert(maxError<1e-12);
assert.equal(right,9511);
console.log({agree:pred.length,right,maxError,tableBytes,first:first.lines.length,cache:second.lines.length});
