// Usage: node verify.mjs /path/to/copied/methods/mapf /path/to/supplement/mapf.csv
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {solver,scenarios,methods} from '../../docs/lab/kori-mapf/engine.js';
import {inspect} from '../../docs/lab/kori-mapf/traffic.js';
const [dir,publication]=process.argv.slice(2),lab=new URL('../../docs/lab/kori-mapf/',import.meta.url);
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const fixture=fs.readFileSync(new URL('selected.txt',lab),'utf8'),binary=fs.readFileSync(new URL('planner.wasm',lab));
assert.equal(hash(fixture),'9ae141e6442a2433183786a42abf626e107810c810486bae80f22fc631eaeed1');
assert.equal(fs.readFileSync(dir+'/raw/selected.txt','utf8'),fixture);
const solve=await solver(binary),jobs=scenarios(fixture);
const key=r=>[r.n,r.method].join('/');
function csv(f){
  const [header,...lines]=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
  return lines.map(line=>{
    const row=line.split(',');
    return Object.fromEntries(header.split(',').map((field,i)=>[field,row[i]]));
  });
}
const native=csv(dir+'/logs/selected.csv'),published=csv(publication);
const paths={},data=fs.readFileSync(dir+'/logs/selected.paths','utf8').trim().split('\n');
for(let i=0;i<data.length;){
  const [method,n]=data[i++].split(' ');
  if(method!=='@')paths[key({n,method})]=data.slice(i,i+=+n).map(s=>s.trim().split(/\s+/).map(Number));
}
const checks=[];
for(const scene of Object.values(jobs))for(const method of methods){
  const plan=solve(scene,method),{frames,waits}=inspect(scene,plan);
  const row=native.find(r=>+r.n===scene.n&&r.method===method);
  const ref=published.find(r=>['map','scen','id','n','method'].every(k=>r[k]===row[k]));
  for(const k of ['first','win','attempts','expanded','plans','cost','makespan']){
    assert.equal(plan[k],+row[k],k);
    if(k in ref)assert.equal(plan[k],+ref[k],k);
  }
  assert.equal(plan.firstExp,+row.first_exp);
  assert.equal(plan.passes.flatMap(p=>p.jobs).reduce((n,j)=>n+j.pops,0),plan.expanded);
  const observed=plan.paths.map(p=>Array.from(p));
  assert.deepEqual(observed,paths[key(row)]);
  assert.equal(frames.at(-1).parked,scene.n);
  const {first,attempts,expanded,cost,makespan}=plan;
  checks.push({map:scene.name,scenario:'random-'+scene.id,n:scene.n,method,first,attempts,expanded,cost,makespan,
    waitTicks:frames.reduce((s,f)=>s+f.waiting,0),blockedNextCells:waits.length,
    cells:observed.reduce((a,b)=>a+b.length,0),pathsSHA256:hash(JSON.stringify(observed))});
}
console.log(JSON.stringify({commit:'1eee18e784b768a96a762386da5f245502f4fa72',inputsSHA256:hash(fixture),wasmSHA256:hash(binary),
  matchedCells:checks.reduce((n,c)=>n+c.cells,0),checks},null,2));
