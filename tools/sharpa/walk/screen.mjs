// Real gallery smoke test. Uses an isolated, temporary browser profile.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {policies} from '../../../docs/lab/sharpa/walk/policies.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,shots,only]=process.argv.slice(2);
if(!/^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/$/.test(site))
  throw Error('node screen.mjs http://127.0.0.1:8000/ [screenshots] [quick]');
if(shots)mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  for(const [lang,width] of [['en',1440],['zh',390]]){
    const page=await browser.newPage({viewport:{width,height:932},reducedMotion:'reduce'});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',e=>{console.log('Page error',e.message);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='warning'&&m.text().startsWith('sharpa'))console.log(m.text())});
    const find=s=>page.locator('.bench '+s),click=s=>find(s).click();
    async function waitFor(gait,setting='100'){
      await page.locator('.sw-ms:enabled,.failure').first().waitFor();
      if(await page.locator('.failure').count())throw Error('Failed to load '+gait);
      assert.equal(await page.locator('.lab-tabs [aria-current="page"]').getAttribute('href'),'#agendex');
      assert.equal(await find('.ag-scene').inputValue(),gait==='wave'?'wave':'walk');
      if(gait==='wave')return;
      assert.equal(await find('.sw-gait').inputValue(),gait);
      assert.equal(await find('.sw-gait option').count(),37);
      assert.equal(await find('.sw-floor').inputValue(),setting);
      assert.equal(await find('.sw-floor option').count(),gait==='F3'?61:['E2','F6','F7'].includes(gait)?41:5);
      assert.equal(await find('.elapsed').textContent(),'0.00 s');
      assert.equal(await find('.program-size').textContent(),policies[gait][1].toLocaleString('en-US')+' B');
      assert.equal(await find('.sw-loads i').count(),5);
    }
    async function waitForTime(seconds){
      await page.waitForFunction(seconds=>document.querySelector('.bench .elapsed')?.textContent===seconds.toFixed(2)+' s',seconds);
    }
    async function snapshot(tag,selector='.stage'){
      if(shots)await find(selector).screenshot({path:shots+'/'+lang+'-'+tag+'.png'});
    }
    async function geometry(){
      const d=await page.evaluate(()=>{
        const box=s=>document.querySelector('.bench '+s).getBoundingClientRect();
        const stage=box('.stage'),problems=[];
        for(const items of [['.ag-scene','.sw-gait','.sw-floor','.elapsed','.stage-head strong'],
          ['.sw-hud','.sw-views','.sw-loads','.pool-finish','.sw-sample','.home'],
          ['.measure span:first-child','.measure span:last-child']]){
          const list=items.map(s=>[s,box(s)]).filter(([,r])=>r.width&&r.height);
          for(const [i,[name,r]] of list.entries()){
            if(r.left<stage.left-1||r.right>stage.right+1)problems.push([name,'clipped']);
            for(const [k,x] of list.slice(i+1)){
              if(x.left<r.right-.5&&r.left<x.right-.5&&r.top<x.bottom-.5&&x.top<r.bottom-.5)
                problems.push([name,k]);
            }
          }
        }
        const gl=document.querySelector('.robot-view'),dim=gl.getBoundingClientRect();
        const c=document.createElement('canvas');c.width=dim.width;c.height=dim.height;
        const ctx=c.getContext('2d');
        ctx.drawImage(gl,0,0,c.width,c.height);
        const data=ctx.getImageData(0,0,c.width,c.height).data;
        let pixels=0;
        for(let i=0;i<data.length;i+=4){
          if(data[i]>145&&data[i+1]>150&&data[i+2]>160)pixels++;
        }
        if(pixels<.003*c.width*c.height)problems.push(['shell missing',pixels]);
        if(document.documentElement.scrollWidth>innerWidth+1)problems.push('page width');
        return {problems,pixels};
      });
      assert.deepEqual(d.problems,[],JSON.stringify([lang,page.viewportSize().width,d]));
    }
    async function source(gait){
      await click('[data-version=raw]');
      const text=await find('.compact').evaluate(e=>e.firstChild.textContent);
      assert.equal(createHash('sha256').update(text).digest('hex'),policies[gait][0]);
      await click('[data-version=trace]');
    }
    await page.goto(site+'?lang='+lang+'#sharpa-walk',{waitUntil:'domcontentloaded'});
    await waitFor('F3');
    await snapshot('start');
    for(const w of only?[width]:lang==='zh'?[390,375,360,320]:[1440,1100,988,900,821,768,625,500,390,320]){
      await page.setViewportSize({width:w,height:932});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      if(w===320)await snapshot('narrow');
      await geometry();
    }
    await page.setViewportSize({width,height:932});
    await click('.step');
    await page.waitForFunction(()=>document.querySelector('.watch output').textContent.includes('0.000 s'));
    await click('[data-version=guide]');
    assert.match(await find('.listing').textContent(),/3\.4663/);
    await source('F3');
    await click('.sw-loads');
    assert.equal(await find('.sw-loads strong').textContent(),'rad');
    await click('.sw-ms');await waitForTime(.01);
    await page.waitForFunction(()=>document.querySelector('.watch output').textContent.includes('1 / 1,000'));
    await click('.exec-button');
    assert.match(await find('.exec-list').textContent(),/mj_step/);
    assert.match(await find('.exec-list').textContent(),/np\.clip/);
    await click('.exec-button');
    await click('.sw-loads');
    await click('.sw-sample [data-action=checkpoint]');await waitForTime(5);
    await snapshot('half');
    await click('.sw-ms');await waitForTime(5.01);
    for(const i of [1,2]){
      await find('.sw-views button').nth(i).click();
      await snapshot(i===1?'side':'top');
    }
    await click('.home');await click('.pool-finish');await waitForTime(10);
    await snapshot('end');await geometry();
    assert.equal(await find('.sw-ms').isDisabled(),true);
    console.log(lang,'F3',await find('.measure').innerText(),await find('.sw-hud').innerText());
    if(only){await page.close();break}
    await find('.sw-floor').selectOption('81');await waitFor('F3','81');
    await click('.sw-sample [data-action=checkpoint]');await waitForTime(9.58);
    assert.match(await find('.sw-hud').innerText(),/0\.1 N/);
    await snapshot('dip');
    await click('.sw-ms');await waitForTime(9.59);
    assert.doesNotMatch(await find('.sw-hud').innerText(),/0\.1 N/);
    await find('.sw-floor').selectOption('new-7');await waitFor('F3','new-7');
    assert.equal(new URL(page.url()).searchParams.get('walkMu'),'new-7');
    for(const gait of ['A1','B0','C0']){
      await find('.sw-gait').selectOption(gait);await waitFor(gait);
      assert.equal(new URL(page.url()).searchParams.get('walkMu'),null);
      await source(gait);
      await click('.pool-finish');
      await page.waitForFunction(()=>document.querySelector('.runstate').textContent.match(/Finished|已结束/));
      const end=parseFloat(await find('.elapsed').textContent());
      if(gait==='A1')assert.ok(end<5);else assert.equal(end,10);
      console.log(lang,gait,end,await find('.measure').innerText(),await find('.sw-hud').innerText());
      await snapshot('end-'+gait);
      if(gait!=='A1'){
        await find('.sw-views button').nth(2).click();
        await snapshot('path-'+gait);
      }
    }
    await find('.ag-scene').selectOption('wave');await waitFor('wave');
    assert.equal(new URL(page.url()).searchParams.get('gait'),null);
    await find('.sw-version').selectOption('201');await waitFor('wave');
    await find('.ag-scene').selectOption('walk');await waitFor('F3');
    assert.equal(new URL(page.url()).searchParams.get('wave'),null);
    await page.close();
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close()}
