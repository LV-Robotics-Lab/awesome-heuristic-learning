// Validate all 1,000 FK endpoints, not just the thresholded classifications.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {paired,pairs,probe} from '../../docs/lab/gaofive/tang.js';
const reference=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
const read=async key=>new Uint8Array(readFileSync(new URL('../../docs/lab/gaofive/'+key,import.meta.url))).buffer;
const detailed=[];
let total=0,passed=0,wrong=0,max=0;
for(const [task,key] of Object.entries({jepa:'letters',tracking:'push',cube:'cube',marker:'marker',airpods:'bud'})){
  const rows=reference.filter(x=>x.task===key),cases=await pairs(read,task);
  const count=passed,errors=wrong;
  assert.equal(rows.length,100);
  for(const [i,spec] of cases.entries()){
    const s=probe(task,spec),expected=rows[i];
    assert.equal(s.seed,expected.seed);
    for(const event of paired(s,k=>k)){}
    const error=Math.max(...s.points.map(([x,y],i)=>{const a=i?expected.b:expected.a;return Math.hypot(x-a[0],y-a[1])}));
    detailed.push({...expected,browser_tracked:s.result.ok,max_endpoint_error_mm:error});
    if(error>1e-7||s.result.ok!==expected.tracked){
      if(wrong-errors<2)console.error(task,i,s.points,expected.a,expected.b);
      wrong++;
    }
    assert.equal(s.cancelled,task==='tracking');total++;passed+=s.result.ok;max=Math.max(max,error);
  }
  console.log(task,passed-count,'of 100, mismatches',wrong-errors);
}
console.log({total,passed,wrong,max});
assert.deepEqual([total,passed,wrong],[500,460,0]);
if(process.argv[3])writeFileSync(process.argv[3],detailed.map(x=>JSON.stringify(x)+'\n').join(''));
