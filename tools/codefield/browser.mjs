// Optional UI smoke test. Supply playwright-core and a local Chrome executable.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const data=JSON.parse(fs.readFileSync(new URL('./results.json',import.meta.url)));
const url=new URL(process.env.LAB_URL||'http://127.0.0.1:8000/');
url.hash='codefield';url.searchParams.set('budget','10kB');
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
const failures=[];
try{
  for(const [width,height,cn] of [[1366,840,false],[834,970,true],[390,844,true],[320,768,false]]){
    const phone=width<700;
    const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,deviceScaleFactor:1});
    page.on('pageerror',e=>failures.push(e.message));
    page.on('console',e=>{if(e.type()==='error')failures.push(e.text())});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    const bench=page.locator('.bench.codefield'),q=selector=>bench.locator(selector);
    await bench.waitFor();
    if(cn!==await page.locator('html').evaluate(el=>el.lang==='zh-CN'))await page.locator('#lang').click();
    async function ready(id){
      const ref=data.fields.find(r=>r.budget===id);
      await page.waitForFunction(id=>document.querySelector('.codefield[aria-busy="false"]')?.dataset.budget===id,id,{timeout:150000});
      assert.equal(Number(await bench.getAttribute('data-triangles')),ref.triangles);
      assert.equal(Number(await bench.getAttribute('data-vertices')),ref.vertices);
      assert.equal(Number(await q('.exec-bar').getAttribute('data-operations')),id==='500B'?9:15);
      assert.equal(await q('.hcf-probe').getAttribute('data-line'),id==='500B'?'6':'12');
      assert.match(await q('.hcf-probe code').textContent(),/^RGB #[a-f0-9]{6}$/);
      assert(await q('.hcf-probe').evaluate(p=>p.getBoundingClientRect().left>=
        p.parentNode.querySelector('.hcf-camera').getBoundingClientRect().right));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const overflow=await bench.evaluate(el=>[...el.querySelectorAll('button,input,label,.tools,.measure,.stage-head,.editor-head')]
        .filter(node=>node.clientWidth&&node.scrollWidth>node.clientWidth+2).map(n=>n.className));
      assert.deepEqual(overflow,[]);
      console.log(width,id,ref.triangles);
    }
    await ready('10kB');
    if(width===1366||width===390){
      await q('.exec-button').click();await q('.exec-list li button').nth(3).click();
      assert.match(await q('.hcf-watch output').innerText(),/^y = /);
      // Inspecting a completed interpolation does not advance or rewind the scene.
      assert.equal(await q('.listing .on b').textContent(),'13');
      assert.equal(await q('.listing .picked b').textContent(),'3');
      assert.equal(await q('.hcf-probe').getAttribute('data-line'),'12');
      await q('[data-mode="guide"]').click();assert.equal(await q('.hcf-guide tbody tr').count(),9);
      await q('[data-mode="source"]').click();
      await q('.hcf-files select').selectOption('weights');
      await q('.hcf-params select').selectOption('H');
      await q('.hcf-params input').fill('97');await q('.hcf-params input').press('Enter');
      assert.match(await q('.hcf-weights output').innerText(),/H\[97\]/);
      await q('[data-mode="trace"]').click();await q('.step').click();
      assert.equal(await q('.hcf-watch b').innerText(),'L1');
      assert.equal(await q('.hcf-probe code').textContent(),'');
      assert.equal(await q('.hcf-effect').textContent(),'Δs —');
      for(const n of [2,3,3,3,4,5,6,7]){
        await q('.step').click();
        assert.equal(await q('.listing .on b').textContent(),String(n));
        assert.equal(await q('.hcf-probe').getAttribute('data-line'),String(n-1));
        assert.equal(await q('.hcf-probe code').textContent(),await q('.hcf-watch output').textContent());
        assert.equal((await q('.hcf-effect').textContent())==='Δs —',n<4);
      }
      await q('.speed select').selectOption('60');await q('.toggle').click();
      await page.waitForSelector('.codefield .exec-bar[data-complete="true"]');
      await q('[data-layer="1"]').click();
      await q('.hcf-index').fill('33');await q('.hcf-index').press('Tab');
      assert.equal(await q('.hcf-slider').inputValue(),'33');
      await q('.hcf-auto').click();await q('[data-layer="2"]').click();await q('[data-layer="0"]').click();
      await q('canvas').scrollIntoViewIfNeeded();
      const r=await q('canvas').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
      const read=()=>q('.hcf-watch output').innerText();
      const before=await read();
      if(phone)await page.touchscreen.tap(x+.19*r.height,y+.025*r.height);
      else await page.mouse.click(x+.19*r.height,y+.025*r.height);
      const selected=await read();assert.notEqual(before,selected);
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+.19*r.height,y+.12*r.height,{steps:4});await page.mouse.up();
      assert.notEqual(await read(),selected);
      await q('.hcf-camera').click();assert.equal(await read(),selected);
      await q('.reset').click();assert.equal(await read(),before);
      await q('.enlarge').click();await page.keyboard.press('Escape');
      assert(!await bench.evaluate(el=>el.classList.contains('expanded')));
      const ids=phone?['500B']:data.fields.map(r=>r.budget).filter(id=>id!=='10kB');
      for(const id of ids){await q('.hcf-budget').selectOption(id);await ready(id)}
      await q('.hcf-budget').selectOption('30kB');
      await q('.hcf-budget').selectOption('5kB');await ready('5kB');
    }
    await page.close();
  }
  assert.deepEqual(failures,[]);
  console.log('Chrome',browser.version(),'passed');
}finally{await browser.close()}
