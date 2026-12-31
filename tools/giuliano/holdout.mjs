// Run the full published draw through the browser simulator. The test harness
// sends task, split and index. It never passes reference outcomes to the page.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,upstream,dest]=process.argv.slice(2);
if(!dest)throw Error('Usage: node tools/giuliano/holdout.mjs http://127.0.0.1:4176/ UPSTREAM OUTPUT_DIR');
const site=new URL(base);
assert(['localhost','127.0.0.1'].includes(site.hostname),'Use a local docs server');
const sha=data=>createHash('sha256').update(data).digest('hex');
const released=fs.readFileSync(path.join(upstream,'evidence/final/trials.jsonl'));
assert.equal(sha(released),'acacc06f6d6a6689270065eb51cc08f3466db51c7beb3fb477a227a279758a2f');
const identity=sha(Buffer.concat(['manifest.js','index.js','world.js','python.js','../runner.js'].map(
  name=>fs.readFileSync(new URL('../../docs/lab/giuliano/'+name,import.meta.url)))));
const groups=new Map();
const cases=released.toString().trim().split('\n').map(line=>{
  // These are 19-digit integers. Preserve their decimal strings.
  const ref=JSON.parse(line.replace(/"seed":(\d+)/,'"seed":"$1"'));
  assert.match(ref.seed,/^\d{19}$/);
  const {task,condition}=ref;
  const key=task+'-'+condition;
  const layout=groups.get(key)||0;
  groups.set(key,layout+1);
  return {options:{task,shift:Number(condition==='shift'),layout},ref};
});
assert.equal(cases.length,5000);
assert.equal(groups.size,10);
assert([...groups.values()].every(n=>n===500));
assert.equal(new Set(cases.map(c=>c.ref.seed)).size,cases.length);
fs.mkdirSync(dest,{recursive:true});
const logfile=path.join(dest,'holdout.jsonl');
const rows=fs.existsSync(logfile)?fs.readFileSync(logfile,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
rows.forEach(({tag,seed},i)=>{assert.equal(tag,identity);assert.equal(seed,cases[i].ref.seed)});
assert(rows.length<=cases.length);
const limit=Math.min(5000,Number(process.env.GIULIANO_LIMIT||5000));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const before=Date.now();
try{
  console.log(browser.version(),identity,'resuming at',rows.length);
  assert(rows.every(r=>r.chrome===browser.version()),'Browser version changed');
  while(rows.length<limit){
    const page=await browser.newPage();
    await page.goto(new URL('lab/giuliano/manifest.js',site).href);
    await page.evaluate(async()=>{
      const [{assets},{controller},{simulation},{Runner}]=await Promise.all([
        import('./world.js'),import('./python.js'),import('./index.js'),import('../runner.js')
      ]);
      const [models,agent]=await Promise.all([assets(),controller()]);
      globalThis.episode=async options=>{
        const world=await models(options);
        const sim=simulation(world,agent,false);
        const runner=new Runner(sim);
        for(let i=0;i<15000&&!runner.done;i++)runner.step();
        const result=sim.detail().giuliano.result;
        if(!runner.done||!result||world.tick!==result.ticks||world.start.seed!==result.seed)
          throw Error('Missing verdict or incorrect time or seed');
        return result;
      };
    });
    const end=Math.min(limit,rows.length+50);
    while(rows.length<end){
      const {options,ref}=cases[rows.length];
      const result=await page.evaluate(x=>episode(x),options);
      assert.equal(result.seed,ref.seed);
      assert.equal(result.task,ref.task);
      assert.equal(result.condition,ref.condition);
      assert.equal(typeof result.passed,'boolean');
      const sameImages=result.observations.filter(({tick,sha256},i)=>{
        const p=ref.observations[i];
        return p?.tick===tick&&p.sha256===sha256;
      }).length;
      const errors=Object.entries(ref.initial).flatMap(([id,v])=>v.map((x,i)=>Math.abs(result.initial[id][i]-x)));
      const row={tag:identity,chrome:browser.version(),...options,seed:ref.seed,passed:result.passed,
        verdictMatch:result.passed===ref.passed,ticks:result.ticks,ticksMatch:result.ticks===ref.ticks,
        maxStartError:Math.max(...errors),images:result.observations.length,refImages:ref.observations.length,
        sameImages,commandsMatch:result.commands_sha256===ref.commands_sha256,
        robotMatch:result.robot_sha256===ref.robot_sha256,pushes:result.pushes?.length||0,
        refPushes:ref.pushes?.length||0,failures:result.failures};
      assert(Number.isFinite(row.maxStartError));
      fs.appendFileSync(logfile,JSON.stringify(row)+'\n');
      rows.push(row);
      if(rows.length%25===0||rows.length===1)console.log(rows.length,options.task,options.layout,
        Math.round((Date.now()-before)/1000)+'s',rows.filter(x=>!x.verdictMatch).length,'verdict differences');
    }
    await page.close();
  }
}finally{await browser.close()}
if(rows.length===5000){
  function summarize(arr){
    const sum=key=>arr.reduce((a,b)=>a+Number(b[key]),0);
    return {trials:arr.length,passed:sum('passed'),verdictMatch:sum('verdictMatch'),
      ticks:sum('ticks'),ticksMatch:sum('ticksMatch'),images:sum('images'),refImages:sum('refImages'),
      sameImages:sum('sameImages'),commandsMatch:sum('commandsMatch'),robotMatch:sum('robotMatch'),
      pushes:sum('pushes'),refPushes:sum('refPushes'),maxStartError:Math.max(...arr.map(x=>x.maxStartError))};
  }
  const report={chrome:rows[0].chrome,implementation:identity,reference:sha(released),total:summarize(rows),
    groups:Object.fromEntries([...groups.keys()].map(k=>[k,summarize(rows.filter(
      r=>r.task+'-'+(r.shift?'shift':'regular')===k))])),
    verdictDifferences:rows.filter(r=>!r.verdictMatch).map(r=>r.seed),
    timingDifferences:rows.filter(r=>!r.ticksMatch).map(r=>r.seed)};
  console.log(report.total);
  fs.writeFileSync(path.join(dest,'holdout.json'),JSON.stringify(report,null,2)+'\n');
  const keys=Object.keys(rows[0]).filter(k=>!['chrome','tag','failures'].includes(k));
  const csv=[keys.join(','),...rows.map(row=>keys.map(k=>k==='seed'?'seed-'+row[k]:row[k]).join(','))];
  fs.writeFileSync(path.join(dest,'holdout.csv'),csv.join('\n')+'\n');
}
