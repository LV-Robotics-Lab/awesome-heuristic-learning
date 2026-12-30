// Compare Chrome with check.mjs using the shipped gallery and optionally the
// closest calls on the test set. Reference predictions stay in Node.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [file,site='http://127.0.0.1:4198/',archive]=process.argv.slice(2);
assert.ok(file,'Usage: node agreement.mjs scores.jsonl http://127.0.0.1:4198/ [CIFAR_100_BINARY]');
const base=new URL('lab/cifar100/book/',site).href;
const digest=b=>createHash('sha256').update(b).digest('hex');
const records=readFileSync(file,'utf8').trim().split('\n').map(JSON.parse);
assert.ok([36,10000].includes(records.length));
const all=Buffer.alloc(records.length*400);
const near=[],ties=[];
for(const [i,r] of records.entries()){
  assert.equal(r.i,i);
  assert.equal(r.scores.length,100);
  for(const [k,x] of r.scores.entries()){
    assert.equal(x,x|0);
    all.writeInt32LE(x,i*400+k*4);
  }
  const [first,second]=r.scores.slice().sort((a,b)=>b-a);
  assert.equal(r.winner,r.scores.indexOf(first));
  if(archive&&first-second<=5)near.push(i);
  if(archive&&first===second)ties.push(i);
}
const labels=digest(Buffer.from(records.map(r=>r.winner)));
assert.equal(labels,records.length===36?
  'cf4b2822af71605096f5d0f2dbb91153da079f1b3f299bceb457cc1939cacdaa':
  '8649b63df916bdd841c7a618a522ed38d9268b175be7f866e5d8eb772eeff5c6');

const extra=[],indices=Array.from({length:36},(_,i)=>i);
if(archive){
  assert.equal(records.length,10000,'The close-call check needs a complete score log');
  const data=readFileSync(join(archive,'test.bin'));
  assert.equal(digest(data),'d8b1e6b7b3bee4020055f0699b111f60b1af1e262aeb93a0b659061746f8224a');
  for(const i of near)if(i>=36){
    // Remove both labels. These images stay in the local test harness.
    extra.push(data.subarray(3074*i+2,3074*(i+1)).toString('base64'));
    indices.push(i);
  }
}
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.goto(base+'core.js');
  const actual=await page.evaluate(async ({base,extra})=>{
    const [{prepare,samples},{classify}]=await Promise.all([import(base+'data.js'),import(base+'predict.js')]);
    const {images,m}=await prepare(new AbortController().signal);
    const rows=[];
    function run(rgb){
      const {scores,result}=classify(m,rgb);
      rows.push({winner:result,scores:Array.from(scores)});
    }
    for(let i=0;i<samples;i++)run(images.subarray(3074*i+2,3074*(i+1)));
    for(const bytes of extra)run(Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)));
    return rows;
  },{base,extra});
  assert.equal(actual.length,indices.length);
  for(const [j,row] of actual.entries()){
    const i=indices[j];
    assert.equal(row.winner,records[i].winner,'Browser winner at #'+i);
    assert.equal(row.scores.length,100);
    for(const [k,value] of row.scores.entries())
      assert.equal(value,records[i].scores[k],'Score at image #'+i+', class '+k);
  }
  console.log(JSON.stringify({chrome:browser.version(),gallery:36,
    gallery_score_sha256:digest(all.subarray(0,36*400)),
    ...(archive?{within_five:near,ties}:{}),
    total_images:actual.length,equal_scores:actual.length*100,
    node_records:records.length,node_winner_sha256:labels,node_score_sha256:digest(all)}));
}finally{await browser.close()}
