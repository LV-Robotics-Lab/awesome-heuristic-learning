// Full, independent terminal experiment. This does not repeat the 5000-run
// suite. Published records are compared in Node, never sent into the browser.
import {createRequire} from 'node:module';
import {readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,source,output,from='1',to='500']=process.argv.slice(2);
function records(name,digest){
  const b=readFileSync(join(source,'data/basketball-terminal/'+name+'.jsonl.gz'));
  assert.equal(createHash('sha256').update(b).digest('hex'),digest);
  return gunzipSync(b).toString('utf8').trim().split('\n').map(JSON.parse);
}
const authors={
  paired:records('reference','8eb915b0a4be065b047fb51fe81941ef170eee73dbeb2af61da73987f1ccb452'),
  timed:records('candidate','5026103baee94ac1254820a582b1da7080c2ce3734ee7b89acadcbac6db77ace')
};
assert.ok(Number.isInteger(+from)&&Number.isInteger(+to)&&+from>=1&&+to<=500&&+from<=+to);
const draw=process.env.MW_DRAW||'classic';
assert.ok(['classic','vertex'].includes(draw));
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync',
  '--disable-component-update','--no-first-run','--renderer-process-limit=1','--num-raster-threads=1']});
const reports=[];
try{
  console.log('Chrome',browser.version());
  const page=await browser.newPage();
  await page.route('**/hl15mw-terminal.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Basketball checks</title>'}));
  await page.goto(new URL('hl15mw-terminal.html',site).href);
  await page.evaluate(async draw=>{
    const {programs,load}=await import('./lab/hl15mw/index.js');
    const {settings}=await import('./lab/hl15mw/tasks.js');
    const {Runner}=await import('./lab/runner.js');
    const modules=await programs();
    window.basket=async({kind,index})=>{
      const options=settings(new URLSearchParams({draw,task:'Basketball',actor:kind,layout:index}));
      if(options.lens!==draw)throw Error('Unexpected sensor configuration');
      const api=await load({options,modules,signal:new AbortController().signal});
      const run=new Runner(api),{world,frames}=api.inspect();
      const actions=new Float32Array(2000),success=[],open=[];
      let before,closest=null;
      try{
        while(!run.done){
          run.step();if(run.done)break;
          const {stage,packet}=api.inspect();
          if(stage==='ctrl'){
            actions.set(packet.command,4*world.k);
            if(world.release===world.k+1)before=world.status.obj;
          }
          if(stage==='success'){
            if(!closest||world.status.gap<closest[1])closest=[world.k,world.status.gap];
            if(world.status.ok){
              success.push(world.k);
              if(packet.command[3]<0)open.push(world.k);
            }
          }
        }
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',actions));
        return {...api.result(),success,open,action:hash.toHex(),closest,before,
          finalXYZ:world.status.obj,finalDistance:world.status.gap,
          viewSteps:frames.filter(f=>f.role==='policy').map(f=>f.k)};
      }finally{api.dispose()}
    };
  },draw);
  writeFileSync(output,'');
  for(let i=+from;i<=+to;i++){
    for(const kind of ['paired','timed']){
      const result=await page.evaluate(input=>window.basket(input),{kind,index:i});
      assert.equal(result.lens,draw);
      const ref=authors[kind][i-1];
      assert.equal(result.seed,ref.seed);
      assert.equal(result.seed,authors.paired[i-1].seed);
      assert.equal(result.any,result.success.length>0);
      assert.equal(result.last,result.success.includes(500));
      assert.equal(result.openFinal,result.open.includes(500));
      assert.equal(result.first,result.success[0]||null);
      const diff=(a,b)=>a.filter(t=>!b.includes(t)).length+b.filter(t=>!a.includes(t)).length;
      const row={...result,published:{
        any:ref.any,last:ref.final,first:ref.first,openFinal:ref.open_final,openStreak:ref.terminal_open_streak,
        release:ref.release,proxy:ref.rgb_separation_proxy,gapChange:ref.rgb_gap_change_pixels
      },sameAction:result.action===ref.actions_sha256,tickDiff:diff(result.success,ref.success_steps),
      openDiff:diff(result.open,ref.open_steps)};
      reports.push(row);
      appendFileSync(output,JSON.stringify(row)+'\n');
      if(result.error||result.any!==ref.any||result.last!==ref.final||result.proxy!==ref.rgb_separation_proxy)
        console.log('inspect',i,kind,result.error,result.any,result.last,result.proxy);
    }
    if(i%10===0||i===+to)console.log(new Date().toISOString(),i,'pairs');
  }
  for(const kind of ['paired','timed']){
    const rows=reports.filter(r=>r.kind===kind);
    const totals=Object.fromEntries(['any','last','openFinal','proxy','sameAction'].map(k=>[k,rows.filter(r=>r[k]).length]));
    const matches=Object.fromEntries(['any','last','first','release','proxy','openStreak'].map(k=>[k,rows.filter(r=>r[k]===r.published[k]).length]));
    console.log(kind,JSON.stringify({n:rows.length,totals,matches,tickDiff:rows.reduce((s,r)=>s+r.tickDiff,0)}));
  }
  assert.ok(reports.every(r=>!r.error),'One or more controllers failed');
}finally{await browser.close()}
