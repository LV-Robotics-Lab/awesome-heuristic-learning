import fs from 'node:fs';
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {inspect,dictionary} from '../../docs/lab/sentiment-zh/engine.mjs';
const require=createRequire(import.meta.url);
const {classifyText}=require(process.argv[2]+'/docs/classifier.js');
const {HL_RAW_RULES}=require(process.argv[2]+'/docs/rules_data.js');
assert.equal(dictionary,HL_RAW_RULES);
const rows=JSON.parse(fs.readFileSync(0,'utf8'));
let events=0,biggest=0;
const lines=new Set();
for(const [sentence,label,score,reason,hits] of rows){
  for(const reject of [true,false]){
    const r=classifyText(sentence,HL_RAW_RULES,reject);
    const a=inspect(sentence,reject);
    assert.deepEqual(a.result,r);
    assert.equal(a.events.at(-1).label,r.label);
    assert.equal(a.events.at(-1).score,r.score);
    const votes=a.events.filter(e=>e.ordinal);
    assert.deepEqual(votes.map(e=>e.effW),r.hits.map(h=>h.contribution));
    let sum=-1.5;
    for(const e of votes)assert.equal(sum+=e.effW,e.score);
    for(const e of a.events){
      assert(e.owner.startsWith('classifyText'));
      lines.add(e.pos);
    }
    events+=a.events.length;
    if(!reject)continue;
    biggest=Math.max(biggest,Math.abs(score-r.score));
    assert.equal(r.label,label,sentence);
    assert(Math.abs(r.score-score)<1e-8,sentence);
    assert.equal(r.abstain_reason,reason);
    assert.equal(r.hits.length,hits.length);
    for(const [i,h] of r.hits.entries()){
      assert.equal(h.term,hits[i][0]);
      assert(Math.abs(h.contribution-hits[i][1])<1e-8);
    }
  }
}
console.log(JSON.stringify({rows:rows.length,rawComparisons:rows.length*2,events,maxDelta:biggest,positions:[...lines].sort((a,b)=>a-b)}));
