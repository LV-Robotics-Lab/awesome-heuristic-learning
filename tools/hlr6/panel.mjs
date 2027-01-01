// Check all post-run durations against the three result columns, including
// starts beyond the first 100 rows. This script runs outside the site.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {input,settings,entries,first} from '../../docs/lab/hlr6/trials.js';
import {names,tasks} from '../../docs/lab/hlr6/starts.js';
const [csv,file] = process.argv.slice(2);
const source = csv || new URL('trials.csv', import.meta.url);
const moduleURL = file ? pathToFileURL(file) : new URL('../../docs/lab/hlr6/outcomes.js',import.meta.url);
const read = (await import(moduleURL)).default;
const [header,...lines] = readFileSync(source,'utf8').trimEnd().split(/\r?\n/);
const columns = header.split(',');
const seen = new Set();
const dev = lines[0].startsWith("b-") || lines[0].startsWith("p-");
for(const line of lines){
  const fields = Array.from((line+',').matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g),m=>m[1]??m[2]);
  assert.equal(fields.length,columns.length);
  const r = Object.fromEntries(columns.map((name,index)=>[name,fields[index]]));
  const {group,row,name,layout,seed,extra} = input(r.case);
  assert(!seen.has(layout));
  seen.add(layout);
  assert.equal(r.group,group==='b'?'R6b dev':group==='p'?'R6 dev':group===7?'fresh':'frozen');
  assert.equal(r.task,name);
  assert.equal(+r.seed,seed);
  assert.equal(+r.offset_mm,5*extra);
  const signed=['published','native','chrome'].map(prefix=>{
    const n=+r[prefix+'_steps'],ok=+r[prefix+'_ok'];
    assert.ok([0,1].includes(ok)&&Number.isInteger(n)&&n>0);
    return ok?n:-n;
  });
  assert.deepEqual(read(group,row),signed,r.case);
  const url=new URL(r.url);
  assert.equal(url.hash,'#jepa4993');
  const launch=settings(url.searchParams);
  assert.equal(launch.layout,layout);
  assert.equal(launch.sight,'live');
  assert.equal(launch.shifted,extra);
  assert.equal(settings(new URLSearchParams({seed})).layout,layout.replace(/^b-/, 'p-'));
}
if(!dev)for(let i=1;i<=7;i++)for(let j=0;j<1000;j++){
  if(!seen.has(i+'-'+j))assert.equal(read(i,j),null);
}
if(!csv)assert.equal(seen.size,7000);
if(dev)for(let j=0;j<216;j++){
  const a=input('p-'+j),b=input('b-'+j);
  assert.equal(a.seed,b.seed);
  assert.equal(a.task,b.task);
  assert.equal(a.extra,b.extra);
  assert.equal(seen.has(a.layout),seen.has(b.layout));
}
for(const g of [1,2,3,4,5,6,7,'b','p']){
  const slots=new Set(),count=typeof g==='number'?1000:216;
  for(const [i,task] of tasks.entries()){
    const rows=entries(g,i);
    assert(rows.length);
    assert(rows.includes(input(first(g,i)).row));
    if(typeof g==='number')assert.equal(rows.length,200);
    for(const row of rows){
      const id=g+'-'+row,decoded=input(id);
      assert(!slots.has(row));
      slots.add(row);
      assert.equal(decoded.index,i);assert.equal(decoded.name,names[i]);
      assert.equal(settings(new URLSearchParams({layout:id,task})).layout,id);
      assert.equal(settings(new URLSearchParams({layout:id,task:names[i]})).layout,id);
      const alternate=settings(new URLSearchParams({layout:id,shift:decoded.extra?'0':'5',sight:'stale'}));
      assert.equal(alternate.seed,decoded.seed);
      assert.equal(alternate.shifted,!decoded.extra);
      assert.equal(alternate.sight,i<2?'stale':'live');
    }
  }
  assert.equal(slots.size,count);
}
assert.equal(input('b-216'),undefined);
assert.equal(settings(new URLSearchParams()).layout,'1-672');
assert.equal(input('7-1000'),undefined);
console.log('Verified',seen.size,'rows and',seen.size*3,'reference durations');
