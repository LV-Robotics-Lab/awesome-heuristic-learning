// Usage: node check.mjs path/to/pinned/release [--phases /tmp/phases.json | checks.json reference.json native.json]
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadPyodide} from '../../../docs/lab/pybot/python/pyodide.mjs';
import {solver} from '../../../docs/lab/vendor/mj315/index.js';
import {Runner} from '../../../docs/lab/runner.js';
import {controller,asset} from '../../../docs/lab/pen/eason/source.js';
import {simulation,engine} from '../../../docs/lab/pen/eason/index.js';

const [dir,out,ref,native]=process.argv.slice(2);
const local=s=>fileURLToPath(new URL('../../../docs/lab/'+s,import.meta.url));
globalThis.location={hostname:'localhost'};
globalThis.fetch=async u=>{
  if(typeof u==='string')throw Error('Offline checks require the pinned local release');
  return new Response(await readFile(u.pathname.includes('/media/sources/pen-eason-')?join(dir,u.pathname.split('pen-eason-')[1]):u));
};
const py=await loadPyodide({indexURL:local('pybot/python/'),packageBaseUrl:local('hlimage/wheels/')});
await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
const signal=new AbortController().signal;
const program=await controller(signal,()=>py);
assert(program.raw);
if(out==='--phases'){
  await writeFile(ref,JSON.stringify([program.sin,program.cos]));
}else{
  const hand=await asset('hand',signal),mesh=await asset('visual',signal);
  const live=engine(await solver(signal),hand),branch=engine(await solver(signal),hand);
  const dtype=JSON.parse(await readFile(native));
  const results=[];
  const task=simulation(live,branch,mesh,program,870001,en=>en),runner=new Runner(task);
  for(const row of JSON.parse(await readFile(ref))){
    const {seed,choices,stats}=row;
    const cpu=dtype.find(v=>v.seed===seed);
    if(!cpu)continue;
    runner.reset(seed);
    const seen=new Set();
    while(!task.checkpoint())runner.step();
    assert.equal(task.data.time,0);
    assert.equal(task.detail().eason.scores.length,18);
    assert.equal(task.detail().eason.pick,choices[0][0]);
    runner.reset(seed);
    const start=performance.now();
    while(!runner.done)while(runner.next())seen.add(runner.event.line);
    const result=task.report();
    assert.equal(choices.length,result.choices.length);
    const maxScoreError=Math.max(...choices.map(([idx,score],i)=>{
      assert.equal(idx,result.choices[i][0]);
      return Math.abs(score-result.choices[i][1]);
    }));
    assert(maxScoreError<1e-9);
    for(const [k,v] of Object.entries(stats)){
      if(typeof v==='number')assert(Math.abs(v-result.stats[k])<1e-9,k);
      else assert.equal(v,result.stats[k]);
    }
    assert.equal(seen.size,task.lines.length);
    const different=cpu.choices.findIndex(([choice],i)=>choice!==result.choices[i]?.[0]);
    const check={seed,cycles:choices.length,maxScoreError,firstChoice:choices[0][0],firstDivergentNativeCycle:different===-1?null:different+1,
      native:cpu.stats,aligned:stats,wasm:result.stats};
    console.log(seed,check.wasm.effective,check.wasm.pass,maxScoreError,(performance.now()-start)/1000);
    results.push(check);
    await writeFile(out,JSON.stringify(results,null,2)+'\n');
  }
  live.mj.model.delete();branch.mj.model.delete();
}
program.destroy();
