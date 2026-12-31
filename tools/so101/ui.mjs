import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,shots,filter='both']=process.argv.slice(2);
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base))throw Error('Use a loopback HTTP server');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']});
try{
  for(const [mode,lang,width,height] of [['swap','en',1440,1024],['stack','zh',390,890]]){
    if(filter!=='both'&&filter!==mode)continue;
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',deviceScaleFactor:1});
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    page.setDefaultTimeout(120000);
    const errors=[];
    page.on('pageerror',e=>{console.error('page',e.message);errors.push(e.message)});
    page.on('console',m=>{if(['error','warning'].includes(m.type())&&!m.text().includes('Failed to load resource'))console.log('page',m.text().slice(0,420))});
    const view=page.locator('.bench.so101');
    const attr=k=>view.getAttribute('data-'+k);
    const waiting=async fn=>{
      await Promise.race([page.waitForFunction(fn),page.waitForSelector('.so101 .rv-wait small').then(async()=>{throw Error(await page.locator('.so101 .rv-wait').textContent())})]);
    };
    const screen=async name=>{if(shots&&shots!=='-')await view.screenshot({path:join(shots,mode+'-'+name+'.png')})};
    const pause=async()=>{if(await view.evaluate(e=>e.classList.contains('playing')))await view.locator('.toggle').click()};
    const check=async()=>{
      const s=await view.evaluate(e=>{
        const row=e.querySelector('.rv-row.on');
        const match=e.querySelector('.exec-bar')?.dataset.cycle===e.dataset.soCycle&&row?.dataset.pos===e.dataset.soLine&&row?.dataset.source===e.dataset.soSource;
        const issue=[];
        for(const k of ['.stage-head','.so-tabs','.so-bar','.so-bottom','.so-result','.measure','.tools','.editor-head','.so-cameras']){
          const q=e.querySelector(k);
          if(q.clientWidth&&q.scrollWidth>q.clientWidth+1)issue.push([k,q.clientWidth,q.scrollWidth]);
        }
        return {match,issue,kind:e.dataset.soKind,tick:+e.dataset.soTick,line:+e.dataset.soLine,
          time:+e.dataset.soTime,source:e.dataset.soSource,action:e.dataset.soQ,visit:e.dataset.cursor};
      });
      assert(s.match);assert.deepEqual(s.issue,[]);
      return s;
    };
    const step=async()=>{
      const at=await attr('cursor');
      await view.locator('.step').click();
      await page.waitForFunction(i=>document.querySelector('.bench.so101').dataset.cursor!==i,at);
      return check();
    };
    try{
      await page.goto(base+'?lang='+lang+'&task='+mode+'#so101',{waitUntil:'domcontentloaded'});
      await waiting(()=>document.querySelector('.bench.so101')?.dataset.soKind==='setup');
      console.log(mode,'setup',await attr('so-webgl'),await attr('so-live'));
      assert.equal(await attr('so-live'),'true');assert.equal(await attr('so-webgl'),'true');
      assert.equal(await view.locator('.table-source').inputValue(),'so101');
      await check();await screen('start');
      let a=await step();
      if(a.kind==='layout')a=await step();
      assert.equal(a.kind,'sense');
      const b=await step(),d=await step();
      assert.equal(b.kind,'command');assert.equal(b.time,a.time);assert.equal(b.action,a.action);
      assert.equal(d.kind,'step');assert.equal(d.tick,1);assert(Math.abs(d.time-a.time-.02)<1e-9);
      await view.locator('.exec-button').click();
      const calls=view.locator('.exec-list');
      assert((await calls.innerText()).includes('SimWorld.tick › mj_step ×10'));
      const command=calls.locator('li button').filter({hasText:'SimWorld.write'}).last();
      assert((await command.innerText()).includes('L532'));
      await command.click();assert.deepEqual(await check(),b);
      assert.deepEqual(await step(),d);
      await view.locator('.rv-prev').click();assert.deepEqual(await check(),b);
      assert.deepEqual(await step(),d);
      await view.locator('[data-version=raw]').click();
      assert.equal(await view.locator('.rv-raw select').inputValue(),d.source);
      assert.equal(await view.locator('.rv-hot i').first().innerText(),String(d.line));
      await view.locator('[data-version=guide]').click();
      assert((await view.locator('.rv-guide .rv-hot').textContent()).includes('MuJoCo'));
      await view.locator('[data-version=trace]').click();
      await view.locator('.toggle').click();
      await waiting(()=>+document.querySelector('.bench.so101').dataset.soTick>3);
      await pause();const stop=await check();await page.waitForTimeout(200);
      assert.deepEqual(await check(),stop);
      console.log(mode,'paused',stop.kind,stop.tick);
      await view.locator('.so-jump').selectOption('camera');
      await waiting(()=>document.querySelector('.bench.so101').dataset.soKind==='camera');
      await view.locator('.so-inset').waitFor();
      await check();await screen('first');
      await view.locator('.so-inset').click();
      await view.locator('.so-window canvas').waitFor();
      const sha=await page.evaluate(async()=>{
        const c=document.querySelector('.so-window canvas');
        const v=c.getContext('2d').getImageData(0,0,1280,720).data;
        const bgr=new Uint8Array(1280*720*3);
        for(let i=0,j=0;i<v.length;i+=4){
          bgr[j++]=v[i+2];bgr[j++]=v[i+1];bgr[j++]=v[i];
        }
        const bytes=await crypto.subtle.digest('SHA-256',bgr);
        return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
      });
      assert.equal(sha,await attr('so-image'));
      await view.locator('.so-window canvas').click();
      await check();await screen('camera');
      await view.locator('[data-so-tab=servo]').click();await screen('servo');
      await view.locator('[data-so-tab=world]').click();
      await view.locator('[data-so-view=near]').click();
      await view.locator('.so-jump').selectOption(mode==='swap'?'aim':'scoop');
      await waiting(()=>['aim','scoop','done'].includes(document.querySelector('.bench.so101').dataset.soKind));
      await check();await screen('target');
      await view.locator('[data-so-view=tool]').click();await screen('tool');
      await view.locator('[data-so-view=near]').click();
      await view.locator('.so-jump').selectOption('wrist');
      await waiting(()=>['camera','done'].includes(document.querySelector('.bench.so101').dataset.soKind));
      await check();await screen('wrist');
      await view.locator('.rv-end').click();
      await waiting(()=>document.querySelector('.bench.so101').dataset.done==='true');
      const last=await check();assert.equal(last.kind,'done');
      await screen('end');await view.locator('[data-so-tab=test]').click();await screen('score');
      console.log(mode,'end',last.tick,await view.locator('.so-test h4').textContent(),sha);
      if(mode==='swap'){
        await view.locator('.so-example').click();
        await waiting(()=>document.querySelector('.bench.so101').dataset.soKind!=='done'&&
          +document.querySelector('.bench.so101').dataset.soTick>0);
        await pause();
        assert.equal(new URL(page.url()).searchParams.get('gap'),'0.15');
        assert.equal(new URL(page.url()).searchParams.get('seed'),'13');
        await view.locator('.rv-end').click();
        await waiting(()=>document.querySelector('.bench.so101').dataset.done==='true');
        await check();await screen('failure-example');
        await view.locator('[data-so-tab=test]').click();
        assert((await view.locator('.so-scores').innerText()).includes('still held'));
        await screen('stop');
        console.log(mode,'gap 0.15 · seed 13',await view.locator('.so-test h4').textContent());
      }
      await view.locator('.reset').click();
      await waiting(()=>document.querySelector('.bench.so101').dataset.soKind==='setup');
      await view.locator('.so-seed').selectOption('1');
      await waiting(()=>+document.querySelector('.bench.so101').dataset.soTick>=1);
      await pause();await check();
      assert.equal(new URL(page.url()).searchParams.get('seed'),'1');
      // Cancel while Python is suspended and start the other original harness.
      await view.locator('.so-mode').selectOption(mode==='swap'?'stack':'swap');
      await waiting(()=>+document.querySelector('.bench.so101').dataset.soTick>0);
      await pause();await check();
      assert.equal(await attr('so-live'),'true');
      assert.equal(new URL(page.url()).searchParams.get('task'),mode==='swap'?'stack':null);
      assert.deepEqual(errors,[]);
    }catch(e){
      console.error(mode,'failure',await view.count()?await view.locator('.rv-wait').textContent():'missing view');
      if(await view.count())await screen('failure');
      throw e;
    }finally{await page.close()}
  }
}finally{await browser.close()}
