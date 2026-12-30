// Run from the repository root after generating the original reference samples.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Runner} from '../../docs/lab/runner.js';
import {decode,ladder} from '../../docs/lab/codefield/decode.js';
import {sampleTask} from '../../docs/lab/codefield/trace.js';
let cases=0,operations=0,worst=0;
for(const {id,tiny} of ladder){
  const model=decode(fs.readFileSync('docs/lab/codefield/original/'+id+'.py','ascii'),id);
  const rows=JSON.parse(fs.readFileSync((process.argv[2]||'render-qa')+'/'+id+'.json')).queries;
  const task=sampleTask(model,s=>s),runner=new Runner(task);
  for(const [x,y,z,az,el,...expected] of rows){
    const s=Math.sin(el);
    task.sample=()=>({id:cases,point:[x,y,z],direction:[s*Math.cos(az),s*Math.sin(az),Math.cos(el)]});
    task.preferred=cases%2?null:cases%model.rank;
    runner.reset();
    while(!runner.done)runner.next();
    const state=runner.state(),ops=state.trace.ops;
    assert(state.trace.complete&&runner.done);
    assert.equal(state.line,task.lines.length-1);
    const outside=!tiny&&expected[0]===-1&&expected.slice(1).every(v=>v===0);
    assert.equal(ops.length,outside?3:tiny?9:15);
    assert.equal(ops[0].calls[0].path,'tick › sample');
    if(!outside){
      assert.equal(ops[2].owner,'tick › P › values');
      assert.equal(ops[2].calls[0].path,'tick › P › values › '+(tiny?'windowAxis':'interpolate'));
      if(tiny)for(const op of ops.slice(2,5)){
        assert.ok(op.calls.some(c=>c.path.endsWith('windowAxis › logistic')&&c.n===19));
      }
      const effects=ops[5].calls.filter(c=>c.path.endsWith('strongest › effect'));
      if(task.preferred===null)assert.equal(effects[0].n,model.rank);
      else assert.equal(effects.length,0);
      if(!tiny)assert.equal(ops.at(-2).calls[0].path,'tick › P › color › light');
    }
    assert.equal(task.result.length,4);
    worst=Math.max(worst,...task.result.map((v,i)=>Math.abs(v-expected[i])));
    operations+=ops.length;cases++;
  }
}
assert(worst<1e-9);
console.log(JSON.stringify({cases,operations,worst}));
