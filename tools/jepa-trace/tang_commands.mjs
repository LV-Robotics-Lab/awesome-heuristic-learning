// Compare every joint command with the checked native probe, including the
// watch window and replanning after the wrist image is removed.
import {createHash} from 'node:crypto';
import {createReadStream,readFileSync} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {pairs,paired,probe} from '../../docs/lab/gaofive/tang.js';

const key={letters:'jepa',push:'tracking',cube:'cube',marker:'marker',bud:'airpods'};
const read=async k=>new Uint8Array(readFileSync(new URL('../../docs/lab/gaofive/'+k,import.meta.url))).buffer;
const digest=v=>createHash('sha256').update(v).digest('hex');
const inputs={},index={};
for(const task of Object.values(key)){
  inputs[task]=await pairs(read,task);index[task]=0;
}
let count=0,commands=0,images=0,max=0,wrist=0,matched=0,endpoint=0;
const stream=createReadStream(process.argv[2]).pipe(createGunzip());
for await(const text of createInterface({input:stream})){
  const row=JSON.parse(text),task=key[row.task],i=index[task]++;
  const spec=inputs[task][i],s=probe(task,spec);
  assert.equal(spec[0],row.seed);
  assert.deepEqual(spec[1],row.origin);
  assert.deepEqual(spec[2],row.shift);
  const records=row.runs.map(v=>({data:Buffer.from(v.q,'base64'),head:[],steps:0,scans:0,lost:null,wrist:null}));
  for(const stage of paired(s,k=>k)){
    const j=Number(s.name==='B'),r=records[j],native=row.runs[j];
    if(stage==='head'){r.head.push(digest(s.head));images++}
    if(stage==='wrist'){r.wrist=digest(s.wrist);wrist++}
    if(stage==='cancel')r.lost=r.steps;
    if(stage==='next'){
      assert.equal(s.q.length,16);
      for(let a=0;a<s.q.length;a++){
        const d=Math.abs(r.data.readDoubleLE((r.steps*16+a)*8)-s.q[a]);
        assert.ok(d<1e-10,[task,i,s.name,r.steps,a,d].join(' '));
        max=Math.max(max,d);
      }
      r.steps++;commands++;
    }
    if(stage==='approach')r.scans++;
    if(stage==='point'){
      assert.deepEqual(r.head,native.head);
      assert.equal(r.wrist,native.wrist);
      assert.equal(r.lost,native.lost);
      assert.equal(r.steps,native.commands);
      assert.equal(r.scans,native.scanned);
      const p=s.points[j],q=j?row.b:row.a;
      endpoint=Math.max(endpoint,Math.hypot(p[0]-q[0],p[1]-q[1]));
    }
  }
  assert.equal(s.result.ok,row.tracked);
  count++;matched+=Number(s.result.ok);
}
assert.deepEqual([count,commands,images,wrist,matched],[500,65252,1200,200,460]);
assert.ok(endpoint<1e-7);
console.log({count,commands,images,wrist,matched,max,endpoint});
