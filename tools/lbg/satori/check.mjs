// Compare independently generated actions and Box2D outcomes with replay.py.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadBox} from '../../../docs/lab/classic/box/physics.js';
import {firstSeed,lastSeed,streamAt,ship,decide} from '../../../docs/lab/classic/box/timing.js';
const [panel,save,maxSeeds]=process.argv.slice(2);
if(!panel||!save)throw Error('check.mjs panel.csv verification.json [numberOfStarts]');
const starts=maxSeeds?Number(maxSeeds):lastSeed-firstSeed+1;
const site=new URL('../../../docs/lab/classic/box/',import.meta.url);
const wasm=readFileSync(new URL('world.wasm',site)),data=readFileSync(new URL('starts.bin',site));
const streams=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
const sha=b=>createHash('sha256').update(b).digest('hex');
const kernel=await loadBox(wasm);
const reference=readFileSync(panel,'utf8');
const table=reference.trim().split(/\r?\n/).slice(1);
assert.equal(table.length,21*(lastSeed-firstSeed+1));
const stats=Array.from({length:21},(_,id)=>({id,landed:0,scoreAtLeast200:0,matched:0,ticks:0,largestScoreError:0}));
let differed=0,oracle=0,totalSteps=0;
const sample=[];
const rows=[];
for(let j=0;j<starts;j++){
  const seed=firstSeed+j,stream=streamAt(streams,seed);
  let base,any=false;
  for(const id of [15,...stats.map(s=>s.id).filter(i=>i!==15)]){
    const [s,i,score,count,ok,over,te,tr,active,split,,side]=table[j*21+id].split(',').map(Number);
    assert.equal(s,seed);assert.equal(i,id);
    const env=ship(kernel,stream,id);
    let diff=-1;
    const actions=[];
    while(!env.done){
      const generator=decide(env);
      let next;
      do{next=generator.next()}while(!next.done);
      const u=next.value;
      if(id!==15&&diff<0&&base[env.steps]!==u)diff=env.steps;
      actions.push(u);
      env.step(u);
    }
    if(id===15)base=actions;
    const out=+(env.outcome==='landed'),high=+(env.score>=200);
    const delta=Math.abs(env.score-score),stat=stats[id];
    stat.landed+=out;stat.scoreAtLeast200+=high;stat.ticks+=env.steps;totalSteps+=env.steps;
    stat.largestScoreError=Math.max(stat.largestScoreError,delta);
    if(id<16&&out)any=true;
    const cap=+(env.steps===1000);
    if(out===ok&&over===high&&env.steps===count&&env.firstRule===active&&diff===split&&env.firstSide===side&&
       te===+(env.outcome!=='limit')&&tr===cap&&delta<1e-8)stat.matched++;
    else {
      differed++;
      if(sample.length<10)sample.push({seed,id,delta,steps:[env.steps,count],ok:[out,ok],active:[env.firstRule,active],
        split:[diff,split],side:[env.firstSide,side],te,tr});
    }
    if(seed===72050)rows.push({seed,id,landed:!!out,score:env.score,ticks:env.steps,firstRule:env.firstRule,split:diff});
  }
  oracle+=+any;
  if((j+1)%128===0)console.log(j+1,differed);
}
kernel.dispose();
const result={starts,versions:stats.length,totalSteps,differed,oracle,stats,example:rows,
  hashes:{wasm:sha(wasm),streams:sha(data),native:sha(reference)},sample};
console.log({starts,totalSteps,differed,oracle},sample.slice(0,2));
fs.writeFileSync(save,JSON.stringify(result,null,2)+'\n');
assert.equal(differed,0);
