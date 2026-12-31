// Run from any location with Playwright available on NODE_PATH.
const {strict:assert}=require('node:assert');
const {chromium}=require('playwright');
const base=process.argv[2]||'http://127.0.0.1:4292/';

(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
  const bad=[];
  try{
    for(const [width,query] of [[1460,'?bxAt=straight'],[390,'?lang=zh&rack=m0594&bxAt=check']]){
      const p=await browser.newPage({viewport:{width,height:890}});
      p.on('pageerror',err=>bad.push(err.message));
      p.setDefaultTimeout(65000);
      await p.goto(new URL(query+'#baxter',base).href,{waitUntil:'domcontentloaded'});
      const q=s=>p.locator(s),read=s=>q(s).innerText(),click=s=>q(s).click();
      const stop=n=>q('.bench[data-stop="'+n+'"]').waitFor();
      const check=async()=>{
        await stop(59);
        assert.equal(await q('.bench').getAttribute('data-check'),'1');
        const msg=await read('.bx-info');
        assert.match(msg,width===390?/8 个路点/:/6,133 poses checked · 16 waypoints/);
        console.log(width,msg);
      };
      await q('.bx-space canvas').waitFor();
      if(width===390){
        await check();
        assert.equal(await q('.bx-item option').count(),492);
        await click('.bx-direct');
      }
      await stop(313);
      await q('.bx-space[data-contact]').waitFor();
      assert.ok(Number(await q('.bx-space').getAttribute('data-contact'))>=0);
      if(width===1460)assert.match(await read('.bx-info'),/13\.7%/);
      assert.match(await read('.exec-path'),/plan.*transfer/);
      await click('.exec-button');
      await q('.exec-list').waitFor();
      assert.match(await read('.exec-list'),/transfer/);
      await click('.exec-button');
      await click('.bx-layer');
      assert.equal(await q('.bx-layer').getAttribute('aria-pressed'),'true');
      await click('.bx-angles');
      assert.equal(await q('.bx-angle-row span[title]').count(),28);
      await click('.bx-dismiss');
      await click('[data-version="raw"]');
      assert.equal(await q('.rv-rawbar select').inputValue(),'baxter.cpp');
      assert.match(await read('.rv-raw pre'),/transfer/);
      await click('[data-version="trace"]');
      await click('.bx-check');
      await check();
      await click('.step');
      await q('.bench[data-frame="0"],.bench[data-frame="1"]').waitFor();
      await click('.rv-end');
      await q('.bench[data-done="true"]').waitFor();
      console.log(width,await read('.bx-phase'),await read('.bx-info'));
      assert.match(await read('.bx-info'),width===390?/5\.94 rad/:/19\.10 rad/);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(width===1460){
        await q('.bx-item').selectOption('625');
        await click('.bx-direct');
        await stop(313);
        await q('.bx-space[data-contact="-1"]').waitFor();
        assert.match(await read('.bx-info'),/No detour needed/);
        await q('.bx-group').selectOption('e');
        assert.equal(await q('.bx-item option').count(),495);
        await q('.bx-item').selectOption('e0286');
        await click('.rv-end');
        await q('.bench[data-done="true"][data-check="0"]').waitFor();
        assert.equal(await q('.bench').getAttribute('data-frame'),'');
      }
      await p.close();
    }
    assert.deepEqual(bad,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
