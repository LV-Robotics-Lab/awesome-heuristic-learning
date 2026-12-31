// Run the same live Trial.tick() iterator as the worker, in a single Chrome tab.
// Supply the JSON references exported by prepare.py --kit ... --records ...
import {createRequire} from 'node:module';
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [records,path,site='http://127.0.0.1:4348/']=process.argv.slice(2);
if(!records||!path)throw Error('Expected reference JSON and a separate result .jsonl');
const limit=Number(process.env.COPULA_LIMIT||Infinity);
const rows=JSON.parse(readFileSync(records)).sort((a,b)=>{
  const order=['cube','pods','marker','disturb','jepa'];
  return order.indexOf(a.task)-order.indexOf(b.task);
}).slice(0,limit);
const key=({task,revision,shifted,result,force,flip})=>
  [task,revision,result.seed,Number(shifted),force,flip].join(' ').trim();
const done=new Set();
if(existsSync(path)){
  for(const line of readFileSync(path,'utf8').split('\n')){
    if(line.trim()){
      const id=key(JSON.parse(line));
      assert.ok(!done.has(id),'Duplicated trial '+id);
      done.add(id);
    }
  }
}
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--renderer-process-limit=1','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
  const page=await browser.newPage();
  const harness=new URL('copula-batch.html',site).href;
  await page.route(harness,r=>r.fulfill({status:200,contentType:'text/html',
    body:'<!doctype html><title>PiPER tests</title><link rel="icon" href="data:,">'}));
  await page.goto(harness);
  await page.evaluate(async()=>{
    const [{default:init},{verified},{workcell},{describe},{Trial}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),
      import('./lab/copula/starts.js'),import('./lab/copula/notes.js'),import('./lab/copula/trial.js')
    ]);
    const r=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const mj=await init({wasmBinary});
    if(mj.mj_versionString()!=='4.2.0')throw Error('Wrong MuJoCo version');
    window.episode=async options=>{
      const spec=await workcell(options);
      const trial=new Trial(mj,spec,describe(spec,en=>en));
      try{
        while(!trial.result){
          for(const e of trial.tick())if(!Number.isInteger(e.line))throw Error('Missing trace line');
        }
        return {result:trial.result,steps:trial.step};
      }finally{trial.destroy()}
    };
  });
  console.log('Chrome',browser.version(),rows.length,'trials.',done.size,'from previous run');
  let count=0,mismatch=0;
  const at=Date.now();
  for(const row of rows){
    if(done.has(key(row)))continue;
    if(process.env.COPULA_PAUSE&&existsSync(process.env.COPULA_PAUSE))break;
    const {task,revision,shifted,force,flip,result:target}=row;
    const observed=await page.evaluate(x=>window.episode(x),{task,revision,shifted,force,flip,seed:target.seed});
    const got={task,revision,shifted,force,flip,...observed};
    assert.equal(key(got),key(row));
    appendFileSync(path,JSON.stringify(got)+'\n');
    done.add(key(got));
    const a=target,b=got.result;
    if(a.passed!==b.passed||a.reason!==b.reason||a.seconds!==undefined&&a.seconds!==b.seconds){
      console.log('Mismatch',key(row),a,b);mismatch++;
    }
    if(++count%50===0)console.log(done.size,task,Math.round((Date.now()-at)/1000)+'s',mismatch,'mismatches');
  }
  console.log(done.size<rows.length?'Paused':'Done',done.size);
}finally{await browser.close()}
