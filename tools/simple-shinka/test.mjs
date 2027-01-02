import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {create} from '../../docs/lab/simple-shinka/engine.js';
import {program} from '../../docs/lab/simple-shinka/program.js';
import {Runner} from '../../docs/lab/runner.js';

const read=path=>readFile(new URL('../../docs/lab/'+path,import.meta.url));
const [source,dir]=process.argv.slice(2);
const streams=await read('simple-shinka/streams.json');
assert.deepEqual(streams,await readFile(dir+'/streams.json'));
const engine=await create(await readFile(source),await read('koriwalker/world.wasm'),JSON.parse(streams));
const task=program(engine.text,s=>s);
console.log('seed,steps,native_distance,browser_distance,native_return,browser_return,meters_at_1600,return_at_1600,max_observation_delta,max_action_delta,max_reward_delta,outcome');
for(let seed=0;seed<3;seed++){
  const b=await readFile(dir+'/'+seed+'.bin');
  const tape=new Float64Array(b.buffer,b.byteOffset,b.byteLength/8);
  assert.equal(tape.length%54,0);
  const env=engine.reset(seed);
  const runner=new Runner({...task,tick:()=>engine.tick(env,task.emit)});
  let state=0,action=0,reward=0,score=0,travel,standard;
  while(!runner.done){
    const offset=env.steps*54;
    const ref=tape.subarray(offset,offset+54);
    assert.equal(ref.length,54);
    for(let i=0;i<24;i++)state=Math.max(state,Math.abs(env.state[i]-ref[i]));
    while(runner.next()){}
    assert.equal(runner.ops.length,13);
    const calls=runner.ops.flatMap(event=>event.calls||[]);
    assert.equal(calls.filter(x=>x.path.endsWith('main › math.tanh')).length,8);
    assert.equal(calls.find(x=>x.path.endsWith('_clip')).n,4);
    assert.equal(calls.find(x=>x.path.endsWith('kernel.motor')).n,4);
    assert.equal(calls.find(x=>x.path.endsWith('kernel.advance')).n,1);
    assert.equal(calls.find(x=>x.path.endsWith('kernel.ray')).n,10);
    for(let i=0;i<24;i++)state=Math.max(state,Math.abs(env.state[i]-ref[30+i]));
    for(let i=0;i<4;i++)action=Math.max(action,Math.abs(env.action[i]-ref[24+i]));
    reward=Math.max(reward,Math.abs(env.reward-ref[28]));
    score+=ref[28];
    assert.equal(env.pose[0],ref[29]);
    if(env.steps===1600){travel=env.pose[0]-env.x0;standard=env.score}
  }
  assert.equal(env.steps,tape.length/54);
  assert.equal(env.outcome,'finish');
  assert.equal(state,0);
  assert(action<1e-14&&reward<1e-14);
  assert(Math.abs(score-env.score)<1e-10);
  console.log([seed,env.steps,tape.at(-25)-env.x0,env.pose[0]-env.x0,score,env.score,travel,standard,state,action,reward,env.outcome].join(','));
}
engine.dispose();
