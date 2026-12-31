// Exercise the gallery as a reader, including on a project subpath.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {mkdirSync,readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,out]=process.argv.slice(2);
if(!site?.endsWith('/'))throw Error('node screen.mjs http://127.0.0.1:8000/ [screenshots]');
if(out)mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const errors=[];
try{
  for(const [lang,width] of [['en',1440],['zh',390]]){
    const zh=lang==='zh';
    const page=await browser.newPage({viewport:{width,height:932},reducedMotion:'reduce'});
    page.setDefaultTimeout(70000);
    page.on('pageerror',e=>errors.push(e.message));
    const q=s=>page.locator('.bench '+s),click=s=>q(s).click();
    const snap=async k=>{if(out)await q('.stage').screenshot({path:out+'/'+lang+'-'+k+'.png'})};
    async function geometry(){
      const result=await page.evaluate(()=>{
        const box=s=>document.querySelector('.bench '+s).getBoundingClientRect();
        const stage=box('.stage');
        const overlap=[];
        for(const list of [['.ag-scene','.sw-version','.elapsed','.stage-head strong'],
          ['.sw-views','.sw-hud'],['.pool-finish','.sw-sample','.home'],['.measure span:first-child','.measure span:last-child']]){
          const all=list.map(s=>[s,box(s)]).filter(([,r])=>r.width&&r.height);
          for(const [i,[name,r]] of all.entries()){
            if(r.left<stage.left-1||r.right>stage.right+1)overlap.push([name,'clipped']);
            for(const [k,x] of all.slice(i+1))
              if(x.left<r.right-.2&&r.left<x.right-.2&&r.top<x.bottom&&x.top<r.bottom)overlap.push([name,k]);
          }
        }
        // Inspect the rendered cube itself. DOM-only checks miss the camera framing.
        const canvas=document.querySelector('.sw-overlay').previousElementSibling;
        const b=canvas.getBoundingClientRect();
        const c=document.createElement('canvas');c.width=b.width;c.height=b.height;
        const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0,c.width,c.height);
        const data=ctx.getImageData(0,0,c.width,c.height).data;
        const buttons=[box('.pool-finish'),box('.sw-sample'),box('.home')].filter(x=>x.width);
        let hit=false,pixels=0;
        for(let i=0;i<data.length;i+=4){
          if(data[i]>116&&data[i]>data[i+1]*1.45&&data[i+1]>data[i+2]*1.3){
            pixels++;
            const x=b.left+(i/4)%c.width,y=b.top+Math.floor(i/4/c.width);
            if(buttons.some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom))hit=true;
          }
        }
        if(hit||pixels<80)overlap.push(['cube',pixels,hit]);
        return {overflow:document.documentElement.scrollWidth>innerWidth+1,overlap};
      });
      assert.deepEqual(result,{overflow:false,overlap:[]},JSON.stringify(result)+' '+page.viewportSize().width);
    }
    async function ready(version){
      await page.locator('.sw-ms:enabled,.failure').first().waitFor();
      if(await page.locator('.failure').count())throw Error(await page.locator('.failure').first().innerText());
      assert.equal(await q('.sw-version').inputValue(),version);
      assert.equal(await q('.elapsed').textContent(),'0.000 s');
      assert.equal(await q('.program-size').textContent(),version==='201'?'1,286 B':'920 B');
      assert.equal(await page.locator('.lab-tabs [aria-current="page"]').getAttribute('href'),'#agendex');
    }
    async function waitTime(ms){
      await page.waitForFunction(ms=>document.querySelector('.bench .elapsed')?.textContent===(ms/1000).toFixed(3)+' s',ms);
    }
    await page.goto(site+'?lang='+lang+'#sharpa-lift',{waitUntil:'domcontentloaded'});
    await ready('479');
    await snap('start');
    for(const w of zh?[390,375,360,320]:[1440,1120,980,868,795,761,705,530,450]){
      await page.setViewportSize({width:w,height:932});await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));await geometry();
    }
    if(zh)await snap('narrow');
    await page.setViewportSize({width,height:932});
    await click('.step');
    await page.waitForFunction(()=>document.querySelector('.watch output').textContent.includes('0.000000'));
    await click('[data-version=guide]');
    assert.match(await q('.listing').textContent(),/225\.5/);
    await click('[data-version=trace]');
    for(const [version,ms,next,end] of [['479',624,3,1080],['201',685,1,1115]]){
      if(version==='201'){
        await q('.sw-version').selectOption('201');
        await ready('201');
        assert.equal(new URL(page.url()).searchParams.get('wave'),'201');
      }
      await click('[data-version=raw]');
      assert.equal(await q('.compact').evaluate(el=>el.firstChild.textContent),readFileSync(new URL('../../docs/lab/sharpa/'+version+'.py.txt',import.meta.url),'utf8'));
      await click('[data-version=trace]');
      await click('.sw-sample [data-action=checkpoint]');
      await waitTime(ms);
      assert.match(await q('.watch output').textContent(),/False/);
      assert.match(await q('.measure').textContent(),ms===624?/0\.046 mm.*1\.309 N/:/0\.184 mm.*0\.000 N/);
      assert.equal(await q('.sw-hud').getAttribute('data-phase'),ms===624?'lift':'gap');
      await snap('stop'+ms);
      await click('.sw-ms');await waitTime(ms+1);
      assert.equal(await q('.sw-hud').getAttribute('data-phase'),'lift');
      assert.equal(parseInt(await q('.sw-hud span').textContent()),next);
      await snap('after'+ms);
      await click('.home');await click('.pool-finish');await waitTime(end);
      assert.equal(await q('.sw-ms').isDisabled(),true);
      assert.equal(await q('.sw-hud').getAttribute('data-phase'),ms===624?'lift':'gap');
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));await geometry();await snap('end'+end);
      console.log(lang,version,await q('.measure').textContent(),await q('.sw-hud span').innerText());
    }
    await q('.ag-scene').selectOption('belt');
    await q('.seed select:enabled').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('wave'),null);
    assert.equal(new URL(page.url()).searchParams.get('graspScene'),'belt');
    await q('.ag-scene').selectOption('wave');await ready('479');
    assert.equal(new URL(page.url()).searchParams.get('graspScene'),null);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
