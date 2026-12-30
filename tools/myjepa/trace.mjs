// Exercise the same generator and Runner as the worker, with a pause in motion.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import init from '../../docs/lab/vendor/mj42/init.js';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/myjepa/index.js';
import {cameraModule} from '../../docs/lab/myjepa/scene.js';
const root=new URL('../../docs/lab/',import.meta.url);
const mj=await init({wasmBinary:gunzipSync(readFileSync(new URL('vendor/mj42/mujoco.bin',root)))});
const read=async name=>new Uint8Array(readFileSync(new URL('myjepa/'+name,root))).buffer;
const module=await cameraModule(read);
for(const [task,k] of [['push',1],['jepa',1256],['cube',1],['marker',549],['buds',1]]){
  const x=await load({mj,read,module,options:{task,index:k-1}});
  const runner=new Runner(x);
  const start=x.data.qpos.slice();
  assert.equal(x.guide.notes.length,x.lines.length);
  runner.step();
  const first=runner.state();
  assert.match(first.trace.ops[0].owner,/tick › trial › play › top/);
  while(x.detail().myjepa.step<15)runner.step();
  const pause=runner.state(),pose=x.data.qpos.slice();
  assert.deepEqual(runner.state(),pause);assert.deepEqual(x.data.qpos,pose);
  runner.reset();
  assert.equal(x.detail().myjepa.reads,0);
  assert.deepEqual(x.data.qpos,start);
  runner.step();assert.deepEqual(runner.state(),first);
  let steps=0,votes=0,misses=0,score=0;
  while(!runner.done){
    const op=runner.ops.at(-1);
    assert.ok(op.value.length>0);
    assert.ok(op.owner.startsWith('tick › trial'));
    for(const {path} of op.calls||[]){
      if(path.endsWith(' › present')){votes++;if(op.value.endsWith('false'))misses++}
      if(path.endsWith(' › grade'))score++;
      if(path.endsWith(' › servo_step'))steps++;
    }
    runner.step();
  }
  const target=x.result();
  assert.equal(steps,target.frames);assert.equal(score,20);
  if(task==='push')assert.deepEqual([votes,misses,target.hits.length],[6,2,2]);
  assert.equal(target.ok,k===1);
  runner.reset();
  while(!runner.done)runner.advance(.063,4);
  const replay=x.result();
  for(const key of ['ok','errors','shots','n','frames','lifted','arms','time'])
    assert.deepEqual(replay[key],target[key]);
  // Simulator arithmetic can differ slightly between cold and optimized
  // runs. Preserve exact comparison for every discrete decision above.
  const numbers=r=>[...r.worst,...r.hits,...r.excursions,r.peak,r.turn,r.limit];
  const before=numbers(target),after=numbers(replay);
  assert.equal(before.length,after.length);
  const delta=Math.max(...before.map((x,i)=>Math.abs(x-after[i])));
  assert.ok(delta<1e-8,task+' replay '+delta);
  console.log(task,k,{steps,votes,misses,score,ok:target.ok,delta});
  x.dispose();
}
