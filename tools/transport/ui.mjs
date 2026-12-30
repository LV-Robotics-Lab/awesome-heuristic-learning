// Exercise the integrated showcase, menus and standard production worker.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {start} from './chrome.mjs';
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const out=process.argv[3]?.startsWith('--')?null:process.argv[3];
const local=process.argv.includes('--local');
if(out)mkdirSync(out,{recursive:true});
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1366,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(String(e))});
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(20000);
  const demo=page.locator('.bench.vmas-transport'),item=q=>demo.locator(q),click=q=>item(q).click();
  const watch=(selector,text)=>page.waitForFunction(([q,value])=>document.querySelector('.bench.vmas-transport '+q)?.textContent.includes(value),[selector,text]);
  const snap=async name=>{if(out)await demo.screenshot({path:join(out,name+'.png')})};
  async function ready(){
    await item('.transport-state').waitFor();
    await watch('.elapsed','0.0 s');
    const task=await item('.table-task').inputValue();
    assert.equal(await item('.table-layout option').count(),task==='50'?384:128);
    assert.equal(await item('.table-source').inputValue(),'kori-transport');
    assert.equal(await item('canvas.transport-canvas').count(),1);
    assert.equal(await item('.speed select').inputValue(),'5');
  }
  async function trial(key,value){
    await item('.table-'+key).selectOption(value);await ready();
    assert.equal(new URL(page.url()).searchParams.get(key),value);
    assert.equal(await item('.table-'+key).inputValue(),value);
  }
  async function resize(width){
    await page.setViewportSize({width,height:844});
    await demo.scrollIntoViewIfNeeded();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  async function fit(width,lang){
    await resize(width);await snap('start-'+lang+'-'+width);
    const ok=await demo.evaluate(panel=>{
      const fits=e=>e.scrollWidth<=e.clientWidth+1;
      const r=s=>panel.querySelector(s).getBoundingClientRect();
      const a=r('.pool-finish'),b=r('.transport-jump'),c=r('.transport-angle'),d=r('.home');
      return [fits(document.documentElement),fits(panel),fits(panel.querySelector('.stage-head')),
        a.right<b.left,b.right<c.left,c.right<d.left,r('.transport-state').right<r('.transport-swap').left,
        r('canvas').width>250,Math.abs(r('.viewport').width-r('canvas').width)<2];
    });
    assert.ok(ok.every(Boolean),'Overflow at '+width+' '+ok);
  }
  async function finish(steps,reward){
    await click('.pool-finish');
    await watch('.elapsed',(steps*.1).toFixed(1)+' s');
    const values=await item('.measure b').allTextContents();
    assert.equal(values[0],steps+' / 1900');
    if(reward!==null)assert.equal(values[2],reward.toFixed(2));
    assert.equal(await item(reward===null?'.transport-state.expired':'.transport-state.reached').count(),1);
    assert.equal(await item('.step').isDisabled(),true);
    assert.doesNotMatch(await item('.measure').innerText(),/NaN|Infinity/);
  }
  async function inspect(team){
    await click('.exec-button');const text=await item('.exec-list').innerText();
    assert.match(text,team?/Team\.act › turn/:/HeuristicPolicy\.compute_action › dribble › get_action › hermite/);
    if(!team)assert.match(text,/nPr/);
    assert.match(text,/world\.step › contacts/);
    assert.match(text,/world\.step › measure/);
    assert.doesNotMatch(text,/NaN|Infinity/);
    await click('.exec-button');
  }
  async function source(team,lang){
    const file=team?'policy.py':'transport.py';
    await click('.step');await watch('.watch output','t 0');
    await click('[data-version=raw]');
    await click('.step');await watch('.watch output',file+' · L'+(team?32:214));
    const original=await item('.compact').evaluate(e=>e.firstChild.textContent);
    assert.equal(Buffer.byteLength(original),team?3407:12795);
    assert.equal(createHash('sha256').update(original).digest('hex'),team?
      '9433b58b6d5eeec04c2b24d8ff1ee4e595f10901e74d98d42cf7da0ea511dec9':
      '0c1dff43cb46b351d7180c6cfcde1a14cff231d85563a03895a57dae8efd8aaa');
    assert.ok(await page.evaluate(()=>CSS.highlights?.get('piper-current')?.size===1));
    for(const n of team?[34,40,42,43,46,49,50,51,56]:[215,223,225,288,296,301,328,247]){
      await click('.step');await watch('.watch output',file+' · L'+n);
    }
    await snap(file+'-'+lang);
    await click('[data-version=guide]');
    assert.match(await item('.guide-text').innerText(),lang==='en'?/disk/i:/圆盘/);
    await click('[data-version=trace]');
  }
  async function checkpoint(lang,team){
    await click('.transport-jump');await item('.transport-jump').waitFor({state:'hidden'});
    const label=await item('.transport-state').innerText(),time=await item('.elapsed').innerText();
    assert.match(label,/Hit|接触/);
    await page.waitForTimeout(140);assert.equal(await item('.elapsed').innerText(),time);
    assert.ok(parseFloat(time)>0);
    console.log(lang,team?'Team':'VMAS','contact',label,time);
    const mode=team?'team':'vmas';
    await snap('contact-'+mode+'-'+lang);
    await click('.transport-angle');await snap('close-'+mode+'-'+lang);
    for(const width of [320,1366]){
      await resize(width);
      const boxes=await item('.watch output,.exec-path').evaluateAll(nodes=>nodes.map(e=>[
        e.textContent,e.scrollWidth<=e.clientWidth+1,e.scrollHeight<=e.clientHeight+1]));
      assert.ok(boxes.length===2&&boxes.every(([,wide,tall])=>wide&&tall),JSON.stringify(boxes));
      if(width===320)await snap('narrow-'+mode+'-'+lang);
    }
    await click('.transport-angle');await click('.home');
    assert.match(await item('.transport-angle').innerText(),/Close|近景/);
  }
  for(const lang of ['en','zh']){
    await page.goto(base+'experiments/?lang='+lang+'#transport');
    const go=page.locator('a[href*="#kori-transport"]').first();
    await go.waitFor({state:'attached'});
    const linked=new URL(await go.getAttribute('href'),page.url());
    assert.equal(linked.hash,'#kori-transport');
    assert.equal(linked.searchParams.get('lang')||'en',lang);
    const query='?task=50&layout=1&revision=hold&lang='+lang+(local?'&transportAssets=local':'');
    await page.goto(base+query+'#kori-transport');await ready();
    console.log(lang,'started');
    for(const width of [320,390,834,1366])await fit(width,lang);
    await source(true,lang);
    await checkpoint(lang,true);
    await finish(426,49.19597053528);await snap('delivery-'+lang);await inspect(true);
    await click('.reset');await ready();
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.vmas-transport .elapsed').textContent)>.3);
    await click('.toggle');await page.waitForTimeout(150);
    const time=await item('.elapsed').innerText();
    await page.waitForTimeout(160);assert.equal(await item('.elapsed').innerText(),time);
    assert.ok(parseFloat(time)>0&&parseFloat(time)<42.6);
    await click('.reset');await ready();await click('.transport-swap');await ready();
    assert.equal(new URL(page.url()).searchParams.get('shift'),'mass');
    assert.match(await page.locator('#showcase .blurb').innerText(),/Local test|本地对照/);
    await finish(578,49.20750427246);
    await trial('revision','vmas');await finish(765,49.432046890259);
    await click('.transport-swap');await ready();
    assert.equal(new URL(page.url()).searchParams.has('shift'),false);
    await source(false,lang);await checkpoint(lang,false);
    await finish(572,49.35998153686);await inspect(false);
    await trial('layout','53');await finish(1900,null);await snap('limit-'+lang);
    await trial('task','70');
    assert.equal(await item('.table-layout').inputValue(),'11');
    await finish(833,60.02302742004);
    await trial('revision','hold');await finish(660,59.12952041626);
    await click('.transport-swap');await ready();await finish(485,59.0325679779);
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/1,024/);
    console.log(lang,'passed panels, swap, timeout, source, step, pause, calls, checks and four widths');
  }
  assert.deepEqual(errors,[]);
  console.log('All integrated checks passed');
  await page.close();
}finally{await browser.close()}
