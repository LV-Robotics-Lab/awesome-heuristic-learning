/** Trace a single divergent camera decision and compare hashes with the full sweeps. */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './serve.mjs';
import {start,test} from './browser.mjs';
const path=name=>resolve(import.meta.dirname,name);
const native=JSON.parse(readFileSync(process.argv[2]));
const probe=readFileSync(path('branch.py'),'utf8');
function unchanged(file,row){
  const ref=readFileSync(path(file),'utf8').trim().split('\n').map(JSON.parse)
    .find(r=>r.layout===12&&r.paint==='JEPA'&&r.edit==='308');
  return ['initial','actions','rgb','qpos'].every(k=>row[k]===ref[k]);
}

await launch(async(page,origin)=>{
  await page.goto(origin+'/empty');
  await page.evaluate(start);
  await page.evaluate(s=>{globalThis.batch.interpreter.runPython(s)},probe);
  const row=await page.evaluate(test,{layout:12,task:'jepa_perturbation',paint:'JEPA',revision:'308'});
  const events=await page.evaluate(()=>JSON.parse(globalThis.batch.interpreter.runPython('report()')));
  console.log(JSON.stringify({
    native:{...native,unchanged:unchanged('native.jsonl',native.row)},
    browser:{row,events,unchanged:unchanged('browser.jsonl',row)}
  },null,2));
});
