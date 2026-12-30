// Exercise the site's actual Runner with a suspended, resumed and reset policy.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runner} from '../../docs/lab/runner.js';
import {settings} from '../../docs/lab/gaofive/settings.js';
import {load} from '../../docs/lab/gaofive/index.js';
import {getRuntime} from '../../docs/lab/gaofive/world.js';

const read=async key=>new Uint8Array(readFileSync(new URL('../../docs/lab/gaofive/'+key,import.meta.url))).buffer;
const runtime=await getRuntime(read);
for(const id of ['jepa4868','jepa-fivecpu']){
  const tang=id==='jepa4868';
  assert.equal(settings(new URLSearchParams('layout=-1'),id).index,0);
  for(const task of ['jepa','cube','marker','airpods','tracking']){
    const layout=tang&&task==='jepa'?16:!tang&&task==='airpods'?50:1;
    const options=settings(new URLSearchParams({task,layout}),id);
    const x=await load({id,options,read,runtime});
    const runner=new Runner(x);
    assert.equal(x.lines.length,x.guide.notes.length);
    assert.equal(x.detail().five.number,0);
    const firstState=x.data.qpos.slice();
    runner.step();
    const first=runner.state();
    assert.equal(first.trace.ops.length,1);
    assert.equal(first.trace.seq,1);
    assert.deepEqual(runner.state(),first);
    assert.ok(x.detail().five.rgb.length===(tang?320*240:600*400)*3);
    assert.equal(x.detail().five.rgb,undefined);
    runner.step();runner.step();runner.reset();
    assert.deepEqual(x.data.qpos,firstState);
    assert.equal(runner.state().trace.seq,0);
    assert.equal(x.detail().five.number,0);
    runner.step();assert.deepEqual(runner.state(),first);
    const lines=new Set(),calls=new Set();
    let n=0,commands=0;
    while(!runner.done){
      const tr=runner.state().trace;
      const op=tr.ops.at(-1);
      assert.ok(op.owner.startsWith('tick › '+(tang?'pair':'trial')));
      assert.ok(op.value);
      lines.add(op.line);
      for(const call of op.calls||[]){
        calls.add(call.path.split(' › ').at(-1));
        if(call.path.endsWith(tang?' › dequeue':' › send'))commands+=call.n;
      }
      runner.step();assert.ok(++n<10000);
    }
    const result=x.detail().five;
    assert.ok(result.score);
    if(tang&&task==='jepa')assert.equal(result.score.ok,false);
    assert.equal(commands,result.step);
    assert.ok(calls.has(tang?'IK':'finish'));
    assert.ok(calls.has(tang?'fk':'rgb'));
    assert.equal(result.cancelled===true,tang&&task==='tracking');
    runner.reset();
    let frames=0;
    while(!runner.done){runner.advance(.065,2);assert.ok(++frames<2400)}
    const rerun=x.detail().five;
    assert.deepEqual(rerun.score,result.score);
    assert.equal(rerun.step,result.step);
    console.log(id,task,{n,lines:lines.size,calls:calls.size,commands,ok:result.score.ok});
  }
}
