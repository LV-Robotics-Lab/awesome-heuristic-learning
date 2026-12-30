// From the checkout root run node tools/compact/recognition_trace.mjs /path/to/micro-langid
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runner} from '../../docs/lab/runner.js';
import {nested} from '../../docs/lab/calls.js';
import {createHash} from 'node:crypto';
import {source,model,classify as language} from '../../docs/lab/langid/model.js';
import {classify as command,bytes} from '../../docs/lab/commands/model.js';
import {inputs} from '../../docs/lab/commands/inputs.js';

function stepper(get,len){
  return new Runner({lines:Array(len),tick:()=>nested('classify',get()),readout:()=>[],time:()=>0});
}
function finish(r){
  while(!r.done)r.step();
  const trace=r.state().trace;
  assert.ok(trace.complete);
  assert.equal(trace.seq,1);
  return trace.ops;
}
const calls=(ops,p)=>ops.flatMap(e=>e.calls||[]).filter(c=>c.path.endsWith(' › '+p)).reduce((n,c)=>n+c.n,0);
const js=readFileSync(process.argv[2]+'/langid_micro.js','utf8');
assert.equal(createHash('sha256').update(js).digest('hex'),source.js);
const rules=model(js);
for(const [input,result] of [['','en'],['☀️🎙','en'],['汉字','zh'],['한국어','ko'],['汉한','zh'],['한汉','zh'],['é','fr']]){
  const s={},r=stepper(()=>language(rules,input,s),9);
  r.step();assert.equal(s.best,-1);assert.equal(s.result,'');
  r.step();r.step();assert.equal(s.best,0);
  r.step();r.step();assert.equal(s.tested,0);
  r.step();assert.equal(s.tested,1);
  const first=s.hits[0],ops=finish(r);
  assert.equal(s.hits[0],first);
  assert.equal(calls(ops,'RegExp'),20);assert.equal(calls(ops,'s.text.matchAll'),20);
  assert.equal(calls(ops,'input.toLowerCase'),1);
  assert.equal(s.result,result);
  assert.equal(s.max,Math.max(...s.counts));
  assert.equal(s.best,s.counts.indexOf(s.max));
  if(input==='é')assert.deepEqual(s.hits[1].map(m=>m[0]),[0,1]);
  assert.equal(ops.length,84+ops.filter(o=>o.line===7).length);
}
const shared={};
for(const [slot,record] of inputs.examples.entries()){
  const url='../../docs/lab/commands/'+inputs.labels[slot%12]+(slot>=12?'-miss':'')+'.wav';
  const data=readFileSync(new URL(url,import.meta.url)).subarray(44);
  const x=new Int16Array(data.buffer,data.byteOffset,data.length/2);
  const r=stepper(()=>command(x,shared),13);
  r.step();r.step();r.step();assert.equal(shared.result,null);
  assert.equal(shared.scores,null);assert.equal(shared.bands,null);
  if(shared.active){
    r.step();r.step();const before=shared.bands;
    const ops=finish(r);
    assert.equal(shared.bands,before);
    assert.deepEqual(ops.map(o=>o.line),Array.from({length:13},(_,i)=>i));
    for(const [fn,n] of [['spectrum',1],['pow',2196],['dot',12],['argmax',1]])assert.equal(calls(ops,fn),n);
    assert.equal(ops[9].calls.length,1);
    assert.deepEqual(shared.key,bytes);
    for(const [i,row] of shared.weights.entries()){
      const score=row.reduce((v,w,j)=>v+Number(w)*shared.features[j],0);
      assert.equal(shared.scores[i],score);
      assert.equal(row[182],BigInt.asIntN(64,BigInt(bytes[182])**BigInt(11+i)));
    }
  }else finish(r);
  assert.equal(shared.result,record.expected);
}
for(const x of [new Int16Array(),new Int16Array(16000),new Int16Array(31).fill(71)]){
  const ops=finish(stepper(()=>command(x,shared),13));
  assert.deepEqual(ops.map(o=>o.line),[0,1,2,12]);
  assert.equal(shared.result,10);
  for(const name of ['weights','bands','energy','features','scores','pooled'])assert.equal(shared[name],null);
  for(const fn of ['spectrum','pow','dot','argmax'])assert.equal(calls(ops,fn),0);
}
console.log('OK · defaults, ties, overlaps, 24 clips, 3 constant cases, real calls and dot products');
