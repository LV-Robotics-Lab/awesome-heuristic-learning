// node tools/four-cv/check.mjs <directory containing the pinned files>
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {verify,files,published} from '../../docs/lab/four-cv/assets.js';
const folder=process.argv[2];
if(!folder)throw Error('Pass a directory for the pinned data and model files.');
const inputs={...files,clothes:[files.linear[0].replace('/linear.npz','/clothes.npz'),'442b7d723646e7dbfc2fb1607a7470908d1aff853445a687898e86486f1bde45']};
if(process.argv[3]==='--fetch'){
  await mkdir(folder,{recursive:true});
  for(const name of ['dictionary','linear','reference','clothes','images','labels']){
    const [url,sha]=inputs[name],response=await fetch(url,{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error(name+' HTTP '+response.status);
    const bytes=await verify(new Uint8Array(await response.arrayBuffer()),sha);
    await writeFile(join(folder,url.split('/').pop()),bytes,{flag:'wx'});
    console.error(name,bytes.length);
  }
  process.exit(0);
}
async function archive(name){
  const [url,sha]=inputs[name];
  const raw=await verify(await readFile(join(folder,url.split('/').pop())),sha);
  return url.endsWith('.gz')?gunzipSync(raw):raw;
}
const ref=await archive('reference'),images=await archive('images'),labels=await archive('labels');
const logits=await archive('clothes');
const baseline=Array.from({length:10000},(_,i)=>published(ref,i));
const correct=baseline.filter(([first],i)=>first===labels[i+8]).length;
assert.equal(correct,9361);
const wasm=await readFile(new URL('../../docs/lab/four-cv/fashion.wasm',import.meta.url));
const {instance:{exports:w}}=await WebAssembly.instantiate(wasm);
w._initialize();
const memory=new Uint8Array(w.memory.buffer);
memory.set(await archive('dictionary'),w.buffer(0));memory.set(await archive('linear'),w.buffer(1));w.init();
const sample=process.argv.length>3?process.argv.slice(3).map(Number):[0,1,2,3,4,5,6,7,8,9,17,25];
const cases=[];
for(const id of sample){
  assert(Number.isInteger(id)&&id>=0&&id<10000);
  memory.set(images.subarray(16+784*id,16+784*(id+1)),w.buffer(2));
  w.makeViews();
  let patches=0;
  for(let i=0;i<10;i++){
    w.view(i);
    for(let branch=0;branch<2;branch++){
      for(let mirror=0;mirror<2;mirror++){
        w.begin(branch);
        for(let scale=0;scale<13;scale++){
          w.gradient(scale,mirror);patches+=w.describe()**2;w.assign();
        }
        w.fisher(mirror);
      }
      w.pair();
    }
    w.accumulate();
  }
  assert.equal(patches,1077640);
  w.center();
  const scores=Array.from(new Float32Array(memory.buffer,w.classify(),10));
  const torchBatch=scores.map((_,j)=>logits.readFloatLE(1640569+30+15+20+128+(id*10+j)*4));
  const maxAbsDelta=Math.max(...scores.map((v,j)=>Math.abs(v-torchBatch[j])));
  const predicted=scores.map((_,j)=>j).sort((a,b)=>scores[b]-scores[a]).slice(0,5);
  cases.push({id,label:labels[id+8],published:baseline[id],predicted,scores,torchBatch,maxAbsDelta});
  console.error(id,predicted.join(','),baseline[id].join(','),maxAbsDelta);
}
console.log(JSON.stringify({source:'Jiayi Weng · Fashion-MNIST · four-cv-tasks',publishedCorrect:correct,publishedCount:10000,
  top1Matches:cases.filter(c=>c.predicted[0]===c.published[0]).length,
  top5OrderedMatches:cases.filter(c=>c.predicted.join()===c.published.join()).length,
  sampleCorrect:cases.filter(c=>c.predicted[0]===c.label).length,
  maxAbsDelta:Math.max(...cases.map(c=>c.maxAbsDelta)),cases},null,2));
