// Real-time integration smoke test. Observe DOM updates, never send fake
// worker messages and never seek to a recorded state.
import {launch} from './browser.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const [url,target,images,speed='1']=process.argv.slice(2);
const {browser,page}=await launch(url);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.emulateMedia({reducedMotion:'reduce'});
await page.setViewportSize({width:1320,height:940});
const loc=s=>page.locator('.bench.hlr6 '+s).first();
try{
  await page.goto(url+'?lang=zh#jepa4993',{waitUntil:'domcontentloaded'});
  await loc('.step:enabled').waitFor({timeout:25000});
  await loc('.stage').scrollIntoViewIfNeeded();
  if(speed!=='1')await loc('.speed select').selectOption(speed);
  await page.evaluate(()=>{
    const host=document.querySelector('.bench.hlr6'),deck=host.querySelector('.r6-deck');
    const q=x=>host.querySelector(x);
    const start=performance.now(),rows=window.r6Samples=[];
    new MutationObserver(()=>{
      const d=deck.dataset;
      const r={ms:Math.round(performance.now()-start),arena:+d.arena,predicted:+d.model,
        input:+d.images,n:+d.line,shown:+q('.listing .on b')?.textContent,
        mode:q('.r6-status').dataset.mode,title:q('.r6-status strong').textContent,
        clock:parseFloat(q('.elapsed').textContent),fix:+d.fix};
      const last=rows.at(-1);
      if(!last||['arena','predicted','input','n','fix'].some(k=>r[k]!==last[k]))rows.push(r);
    }).observe(deck,{attributes:true});
  });
  await loc('.toggle').click();
  if(images&&images!=='-'){
    mkdirSync(images,{recursive:true});
    for(const [k,n] of [['observe',238],['impulse',270],['correction',267]]){
      try{
        await page.waitForFunction(([n,k])=>{
          const d=document.querySelector('.r6-deck').dataset;
          return d.done==='true'||+d.line===n&&(k!=='impulse'||+d.arena===3898);
        },[n,k],{timeout:145000});
        if(await loc('.r6-deck').getAttribute('data-done')!=='true')
          await loc('.stage').screenshot({path:join(images,'runtime-'+k+'.png')});
      }catch(e){console.error(e.message)}
    }
  }
  await loc('.r6-deck[data-done="true"]').waitFor({timeout:165000});
  const samples=await page.evaluate(()=>window.r6Samples);
  let mismatch=0,backward=0,blocked=0;
  for(const [i,r] of samples.entries()){
    const old=samples[i-1];
    if(r.n!==r.shown||Math.abs(.002*r.arena-r.clock)>.0001)mismatch++;
    if(old&&(r.arena<old.arena||r.predicted<old.predicted||r.input<old.input))backward++;
    if(r.mode==='model'&&old&&r.arena===old.arena&&r.predicted>old.predicted)blocked++;
  }
  const events=[159,238,260,263,267,113,270,272,275].map(n=>{
    const s=samples.filter(x=>x.n===n);
    const r=n===270?s.find(x=>x.arena===3898):n===113?s.find(x=>x.fix):s[0];
    return {line:n,updates:s.length,example:r||null};
  });
  const summary={chrome:browser.version(),speed,updates:samples.length,mismatch,backward,blocked,events,end:samples.at(-1),errors};
  console.log(summary.end,{mismatch,backward,blocked},events.map(x=>x.line+'/'+x.updates));
  writeFileSync(target,JSON.stringify(summary,null,2)+'\n');
  assert.equal(mismatch+backward+errors.length,0);
  assert(blocked>0&&summary.end.mode==='pass'&&summary.end.arena===19272&&summary.end.input===5);
  for(const n of [159,238,267,270])assert(events.find(e=>e.line===n).example);
}finally{await browser.close()}
