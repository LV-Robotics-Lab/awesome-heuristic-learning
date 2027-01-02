import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadPyodide} from '../../../docs/lab/pybot/python/pyodide.mjs';
import {programs} from '../../../docs/lab/pen/swivel/source.js';
import {Runner} from '../../../docs/lab/runner.js';
const [path,reference,mode,out]=process.argv.slice(2);
if(out)await mkdir(out,{recursive:true});
const bytes=await readFile(path),targets=JSON.parse(await readFile(reference));
assert.equal(targets.length,512);
globalThis.fetch=async u=>new Response(await readFile(u));
const local=s=>fileURLToPath(new URL('../../../docs/lab/'+s,import.meta.url));
const py=await loadPyodide({indexURL:local('pybot/python/'),packageBaseUrl:local('hlimage/wheels/')});
await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
const checks=[],hash=b=>createHash('sha256').update(b).digest('hex');
for(const base of [false,true]){
  const p=await programs(base,new AbortController().signal,async()=>py,bytes);
  for(const ref of targets.filter(r=>r.base===base)){
    const [events,intro,loop]=p.plan(p.release(ref.seed).eye);
    const array=new Float32Array(3000*22);
    for(let i=0;i<3000;i++)array.set(i<intro.length?intro[i]:loop[(i-intro.length)%loop.length],22*i);
    const digest=hash(Buffer.from(array.buffer));
    assert.deepEqual(events.map(r=>r[0]),base?['table','catch','return']:['pose','angles','catch','table','pull','holds','return']);
    checks.push({...ref,digest,exact:ref.sha===digest});
  }
  p.destroy();
}
console.error(checks.length,checks.filter(r=>r.exact).length);
assert(checks.every(r=>r.exact));
const {simulation}=await import('../../../docs/lab/pen/swivel/index.js');
const {solver,world}=await import('../../../docs/lab/vendor/mj315/index.js');
const {sceneBytes}=await import('../../../docs/lab/pen/index.js');
const signal=new AbortController().signal;
const scene=await sceneBytes(signal,false);
const results=[];let accelerated;
for(const base of [false,true]){
  const p=await programs(base,signal,async()=>py,bytes);
  const hand=world(await solver(signal),scene);
  accelerated=hand.accelerated;
  const task=simulation(hand,base,p,en=>en);
  const refset=checks.filter(r=>r.base===base);
  const selected=mode==='all'?refset:refset.slice(0,5);
  for(const expected of selected){
    const {seed}=expected;
    const driver=new Runner(task);
    driver.reset(seed);
    const frames=out?[...hand.data.qpos.subarray(22)]:null;
    const seen=new Set();let writes=0,steps=0;
    while(!driver.done){
      while(driver.next()){
        const op=driver.ops.at(-1);
        for(const c of op.calls||[])seen.add(c.path);
        if(task.lines[op.line]==='d.ctrl[::2] = row')writes++;
        if(op.calls?.some(c=>c.path.endsWith(' › mj_step'))){steps++;frames?.push(...hand.data.qpos.subarray(22))}
        assert(Math.abs(hand.data.time-.005*steps)<1e-7);
      }
      assert(driver.count<=3001);
    }
    const {score,step,touch,floor,warning}=task.detail().swivel;
    if(out){
      const flags=[Number(!!touch),Number(!!floor),Number(warning)];
      const q=Float64Array.from(flags.concat(frames));
      await writeFile(out+'/'+Number(base)+'-'+seed+'.bin',Buffer.from(q.buffer));
    }
    assert.equal(writes*4,steps);
    assert.equal(steps,step);
    assert(seen.has('tick › play › decompress'));
    assert(seen.has('tick › score'));
    assert.equal(driver.count,writes);
    const same=score.passed===expected.passed&&score.horizontal===expected.horizontal;
    results.push({base,seed,steps:step,...score,expected});
    console.error(seed,base,step,score.effective.toFixed(4),expected.effective.toFixed(4),score.horizontal,same);
  }
  task.destroy();
}
console.log(JSON.stringify({accelerated,commands:checks.length,matching:checks.filter(r=>r.exact).length,results},null,2));
