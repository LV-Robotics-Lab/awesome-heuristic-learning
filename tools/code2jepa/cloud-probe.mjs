// HP_BROWSER=chrome node tools/code2jepa/cloud-probe.mjs /path/to/probe-rows.jsonl
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const file=await readFile(process.argv[2],'utf-8');
const refs=file.trim().split('\n').map(l=>JSON.parse(l.replace(/"seed":\s*(\d+)/,'"seed":"$1"'))).filter(r=>r.name==='cheng');
assert.equal(refs.length,500);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined});
try{
  const p=await browser.newPage();
  await p.goto(new URL('jepa/',process.env.BASE||'http://127.0.0.1:4216/').href);
  p.on('pageerror',e=>console.error(e));
  const results=await p.evaluate(async()=>{
    const [{prepare,experiment},{Runner}]=await Promise.all([
      import('../lab/cheng/index.js'),import('../lab/runner.js')
    ]);
    const code=await prepare(),results=[];
    for(const task of ['letters','push','cube','marker','bud']){
      for(let index=0;index<100;index++){
        const sample=experiment(code,{task,index}),runner=new Runner(sample);
        let limit=2000;
        while(!runner.done&&limit-->0)runner.step();
        if(!runner.done)throw Error('Program did not return');
        const paths=runner.ops.flatMap(op=>op.calls?.map(c=>c.path)||[]);
        results.push({...sample.result(),scans:runner.ops.filter(op=>op.line===4).length,
          dbscan:paths.some(s=>s.includes('sklearn.cluster.dbscan'))});
      }
    }
    code.close();return results;
  });
  const summary={total:results.length,matched:0,tracked:0,max_mm:0,scans:0,by_task:{}};
  for(const [i,r] of results.entries()){
    const ref=refs[i];
    assert.equal(r.seed,ref.seed);
    assert.equal(r.task,ref.task);
    assert.equal(r.dbscan,r.task==='push'||r.task==='letters');
    assert.equal(r.ok,ref.tracked);
    summary.matched++;
    summary.tracked+=+r.ok;summary.scans+=r.scans;
    summary.by_task[r.task]=(summary.by_task[r.task]||0)+r.ok;
    for(const [j,k] of ['a','b'].entries()){
      const err=Math.hypot(...ref[k].map((n,d)=>r.points[j][d]-n));
      summary.max_mm=Math.max(summary.max_mm,err);
      assert.ok(err<1e-9,JSON.stringify([r,ref]));
    }
  }
  console.log(JSON.stringify(summary,null,2));
}finally{await browser.close()}
