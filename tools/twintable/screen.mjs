// Run through the public UI in fresh browser contexts. No saved player state.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {originals,rejected} from '../../docs/lab/twintable/manifest.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [url,shots,quick]=process.argv.slice(2);
if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/$/.test(url))throw Error('node screen.mjs http://127.0.0.1:4292/ [screenshots] [quick]');
const sha=code=>createHash('sha256').update(code).digest('hex');
if(shots)mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  for(const lang of quick?['en']:['en','zh']){
    const errors=[];
    const page=await browser.newPage({viewport:{width:1440,height:932},reducedMotion:'reduce'});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    const q=s=>page.locator('.bench '+s),click=s=>q(s).click(),text=s=>q(s).textContent();
    const current=()=>text('.elapsed');
    const save=async(label,selector='.stage')=>{
      if(shots)await q(selector).screenshot({path:shots+'/'+lang+'-'+label+'.png'});
    };
    async function wait(label){
      await page.waitForFunction(x=>document.querySelector('.bench .elapsed')?.textContent===x||document.querySelector('.failure'),label);
      assert.equal(await current(),label);
    }
    async function title(){
      await page.waitForSelector('.tt-views,.failure');
      if(await q('.failure').count())throw Error(await text('.failure'));
      assert.equal(await q('.table-source').inputValue(),'twintable');
      assert.equal(await current(),'0.00 s');
    }
    async function choose(name,value){
      await q('.tt-'+name).selectOption(value);await title();
      assert.equal(await q('.tt-'+name).inputValue(),value);
    }
    async function geometry(label){
      const errors=await page.evaluate(()=>{
        const box=s=>document.querySelector('.tt-bench '+s).getBoundingClientRect();
        const a=box('.stage'),issues=[];
        for(const names of [['.table-source','.tt-task','.tt-version','.tt-open','.elapsed'],
          ['.tt-views','.tt-hud','.tt-actions','.pool-finish','.home'],
          ['.measure>span:first-child','.measure>span:nth-child(2)','.measure>span:last-child']]){
          const visible=names.map(n=>[n,box(n)]).filter(([,r])=>r.width&&r.height);
          for(const [i,[n,r]] of visible.entries()){
            if(r.left<a.left-1||r.right>a.right+1||r.top<a.top-1||r.bottom>a.bottom+1)issues.push(n+' clips');
            for(const [m,g] of visible.slice(i+1)){
              if(r.left<g.right-.5&&r.right>g.left+.5&&r.top<g.bottom-.5&&r.bottom>g.top+.5)issues.push(n+' intersects '+m);
            }
          }
        }
        const src=document.querySelector('.tt-bench .robot-view'),c=document.createElement('canvas');
        c.width=200;c.height=130;
        const ctx=c.getContext('2d');ctx.drawImage(src,0,0,200,130);
        const d=ctx.getImageData(0,0,200,130).data,colors=new Set();
        for(let i=0;i<d.length;i+=4)colors.add((d[i]<<16)+(d[i+1]<<8)+d[i+2]);
        if(colors.size<36)issues.push('empty viewport');
        return issues;
      });
      assert.deepEqual(errors,[],label+' '+JSON.stringify(errors));
    }
    async function source(hash){
      await click('[data-version=raw]');
      const [code,other]=(await q('.compact').evaluate(el=>el.firstChild.data)).split('\n# sim.py\n');
      assert.equal(sha(code),hash);
      const [engine,model]=other.split('\n# scene.py\n');
      assert.equal(sha(engine),originals['sim.py']);
      assert.equal(sha(model),originals['scene.py']);
      if(await current()!=='0.00 s')assert.match(await text('.watch output'),/(sim|policy|base)\.py · L\d+/);
      await click('[data-version=guide]');
      assert.match(await text('.guide-text'),lang==='zh'?/相机|图像|评分/:/RGB|gripper/);
      await click('[data-version=trace]');
    }
    async function finish(success,at){
      await click('.pool-finish');
      await page.waitForFunction(()=>Boolean(document.querySelector('.tt-hud')?.dataset.pass)||document.querySelector('.failure'));
      assert.equal(await q('.tt-hud').getAttribute('data-pass'),String(success));
      if(at)await wait(at);
      assert(await q('.tt-sample').isDisabled());
    }
    await page.goto(url+'?lang='+lang+'#twintable',{waitUntil:'domcontentloaded'});
    await title();await geometry('start');await save('start');
    assert.equal(await q('.tt-version').inputValue(),'before');
    assert.match(await text('.tt-open'),/809/);
    await q('.tt-views button').last().click();
    await page.waitForSelector('.tt-camera:visible');
    assert.match(await text('.tt-photocount'),/Waiting for RGB|等待程序读图/);
    for(let i=0;i<14;i++){
      await click('.step');
      if((await text('.tt-colors')).includes('432'))break;
    }
    assert.match(await text('.tt-colors'),/432/);assert.equal(await current(),'0.00 s');
    const red=q('.tt-mask').nth(2);
    await red.click();assert.equal(await red.getAttribute('aria-pressed'),'true');
    assert.equal(await q('.tt-sensor canvas').first().evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,0,640,480).data;
      let n=0;
      for(let i=0;i<d.length;i+=4)if(d[i]!==20||d[i+1]!==31||d[i+2]!==39)n++;
      return n;
    }),432);
    await save('mask');await red.click();
    await click('.exec-button');assert.match(await text('.exec-list'),/vision/);
    await click('.exec-button');await save('rgb');
    for(let i=0;i<20;i++){
      await click('.step');
      if((await text('.tt-fit')).includes('mm²'))break;
    }
    assert.match(await text('.tt-fit'),/mm²/);await save('fit');
    await q('.tt-views button').first().click();await click('.tt-point');await wait('3.33 s');
    assert.match(await text('.tt-tag'),/3.33/);await source(rejected);
    await geometry('before');await save('first');
    await q('.tt-views button').nth(2).click();await save('side');
    for(const time of ['3.34 s','3.35 s','3.36 s']){await click('.tt-sample');await wait(time)}
    assert.match(await text('.tt-tag'),/3.36/);
    await click('.exec-button');assert.match(await text('.exec-list'),/move/);
    await click('.exec-button');await finish(false,'9.41 s');await save('failure');
    assert.match(await text('.tt-tag'),/lid before insertion|入槽前推盖/);
    console.log(lang,'earbud collision and delayed rejection verified');
    await choose('version','after');await click('.tt-point');await wait('3.70 s');
    assert.match(await text('.tt-tag'),/3.70/);await source(originals['policy.py']);await save('crossing');
    for(const width of [320,360,390,768,820,900,1024,1440]){
      await page.setViewportSize({width,height:932});await geometry('crossing/'+width);
      if([320,390].includes(width))await save('w'+width);
    }
    await finish(true,'13.79 s');await save('seated');
    await click('.reset');await wait('0.00 s');
    await click('.tt-open');
    assert.equal(await q('.tt-seed').inputValue(),'809');
    assert.equal(await q('.tt-preset').count(),21);
    await q('.tt-shift').uncheck();await q('.tt-seed').fill('3102');await save('picker');
    await click('.tt-apply');await title();
    assert.equal(new URL(page.url()).searchParams.get('shift'),'0');
    assert.match(await text('.tt-open'),/3102/);await finish(true);
    await choose('version','idle');await source(originals['base.py']);
    assert.equal(await text('.program-size'),'101 B');
    await finish(false);assert.equal(await q('.measure b').first().textContent(),'0');
    if(!quick){
      await click('.tt-open');await q('.tt-shift').check();await click('.tt-apply');await title();
      await choose('task','disturbed');assert.match(await text('.tt-open'),/20003/);
      await click('.tt-point');await wait('3.75 s');await save('force');
      await finish(true,'29.48 s');assert.equal(await q('.measure b').first().textContent(),'7');await save('recover');
      for(const task of ['letters','markers','cube']){
        await choose('task',task);
        await click('.tt-point');
        await page.waitForFunction(()=>document.querySelector('.bench .elapsed').textContent!=='0.00 s');
        await geometry(task);await save(task);
        await finish(true);await save(task+'-end');
      }
      await click('.reset');await wait('0.00 s');
      await click('.toggle');await page.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed').textContent)>.2);
      await click('.toggle');
      const halted=await current();await page.waitForTimeout(160);assert.equal(await current(),halted);
    }
    assert.deepEqual(errors,[]);console.log(lang,'layout controls, matched repair, source and trace verified');
    await page.close();
  }
}finally{await browser.close()}
