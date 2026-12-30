// Independent bit-by-bit score reconstruction at every voting page.
// This drives the shared browser Runner so the assertions use its call log.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Runner} from '../../../docs/lab/runner.js';
import {readModel,labels} from '../../../docs/lab/cifar100/book/data.js';
import {byteCount,unpack,machine,propose,detail,winner} from '../../../docs/lab/cifar100/book/core.js';
import {fresh,predict} from '../../../docs/lab/cifar100/book/predict.js';
import {buffers} from '../../../docs/lab/cifar100/book/buffers.js';
import {program} from '../../../docs/lab/cifar100/book/guide.js';

const root=new URL('../../../docs/lab/cifar100/book/',import.meta.url);
const input=readFileSync(new URL('examples.bin',root));
const weights=readFileSync(resolve(process.argv[2],'cifar100/no-imports/weights/rules'));
const model=unpack(await readModel(new Response(weights)));
await assert.rejects(readModel(new Response(weights.subarray(1))),/Truncated/);
await assert.rejects(readModel(new Response(new Uint8Array(byteCount+1))),/Oversize/);
const damaged=Buffer.from(weights);damaged[37]^=32;
await assert.rejects(readModel(new Response(damaged)),/digest/);
assert.equal(new Set(model.index).size,295936);
assert.equal(labels(false).length,100);
assert.equal(labels(true).length,100);
assert.equal(winner([2,3,3,1]),1);
for(const [value,expected] of [[.5,0],[1.5,2],[-2.5,-2],[127.5,127],[-500,-127]]){
  const x=new Float32Array(16),out=new Int8Array(16);
  x[0]=value*4;
  propose({model:{index:x.map((_,i)=>i),price:[1]},facts:x},0,0,new Float32Array(16),out);
  assert(out.every(q=>q===expected));
}
const m=await machine(readFileSync(new URL('vision.wasm',root)),model);
const s=fresh(m,input.subarray(3076,6148));
const run=new Runner({...program(en=>en),tick:()=>predict(s),readout:()=>[],time:()=>''});
const visits=Array(14).fill(0),calls=new Map();
const sums=model.opening.slice(),buf=model.weights;
let lastChoices;
while(!run.done){
  while(run.next()){
    const op=run.ops.at(-1);
    visits[op.line]++;
    for(const {path,n} of op.calls??[])calls.set(path,(calls.get(path)??0)+n);
    assert.equal(s.line,op.line);
    assert.equal(s.value,op.value);
    assert.equal(s.published,visits[8]);
    assert.equal(s.compressed,visits[9]);
    assert.equal(s.applied,visits[12]);
    assert.equal(s.result,op.line===13?s.best:null);
    // Test the display offsets independently against each actual return.
    const at=offset=>new Float32Array(m.e.memory.buffer,offset,1)[0];
    const active={1:buffers.field+16*(32*64+32),4:buffers.descriptors,
      5:buffers.gram,7:buffers.gram,8:buffers.features,9:m.e.readings()+4*73984*s.ink};
    if(active[op.line]!==undefined)assert.equal(at(active[op.line]).toPrecision(5),op.value.split(' = ').pop());
    if(op.line===3){
      assert.equal(new Int32Array(m.e.memory.buffer,buffers.places,1)[0],
        Math.ceil(Number(op.value.split(' × ').pop())**2/32)*32);
      assert(Number.isFinite(at(buffers.image)));
    }
    if(op.line===11){
      assert.deepEqual(s.scores,sums);
      assert.equal(s.pending[0],Number(op.value.split(' = ').pop()));
      if(s.applied)assert.deepEqual(s.out,lastChoices);
    }
    if(op.line===12){
      lastChoices=s.out.slice();
      const p=s.applied-1;
      for(let i=0;i<6400;i++){
        const c=i%100,line=Math.floor(i/100),bit=i*5;
        let raw=0;
        for(let j=0;j<5;j++){
          const pos=460308+4000*p+Math.floor((bit+j)/8);
          raw+=(buf[pos]>>((bit+j)%8)&1)<<j;
        }
        const selected=s.out[line*16+raw%16];
        sums[c]+=raw>15?-selected:selected;
        if(i===0||i===6399)assert.equal(detail(model,p,s.out,line,c).word,raw);
      }
      assert.deepEqual(s.scores,sums);
    }
  }
}
assert.deepEqual(visits,[1,4,24,120,120,120,24,168,24,4,1,289,289,1]);
assert.equal(run.count,313);
assert.equal(calls.get('tick › encode › look › e.sample'),120);
assert.equal(calls.get('tick › encode › publish › e.refine'),168);
assert.equal(calls.get('tick › tally › options › propose'),18496);
assert.equal(calls.get('tick › tally › vote'),289);
assert.equal(calls.get('tick › tally › winner'),289);
assert.equal(s.best,33);
assert.equal(s.scores[s.best],81716);
console.log(JSON.stringify({visits,calls:Object.fromEntries(calls),best:s.best,score:s.scores[s.best]}));
