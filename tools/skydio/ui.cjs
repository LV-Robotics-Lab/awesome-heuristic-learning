const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--enable-unsafe-swiftshader','--renderer-process-limit=2','--num-raster-threads=1']});
  const root=process.argv[2]||'http://127.0.0.1:4293/';
  const p=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const at=s=>p.locator(s);
  const click=s=>at(s).click();
  const ready=()=>p.waitForSelector('.x2-flip[data-ready=true]');
  const tick=async k=>assert.equal(await at('.bench').getAttribute('data-tick'),String(k));
  const shot=async n=>{if(process.argv[3])await at('.bench').screenshot({path:process.argv[3]+'/'+n+'.png'})};
  const scene='.pool-scene select';
  p.setDefaultTimeout(45000);
  async function check(width){
    await p.setViewportSize({width,height:940});
    const report=await p.evaluate(()=>{
      const $=s=>document.querySelector(s);
      const overlap=(a,b)=>{
        const x=$(a).getBoundingClientRect(),y=$(b).getBoundingClientRect();
        return x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;
      };
      const wide=['.bench','.x2-mix','.x2-rail','.tools','.stage-head','.editor-head','.measure','.x2-sky']
        .filter(s=>$(s).scrollWidth>$(s).clientWidth+1);
      return {wide,overlap:overlap('.elapsed','.x2-eyes')||overlap('.x2-stats','.x2-eyes')||
        overlap('.x2-start','.elapsed')||overlap('.x2-start','.pool-scene select')};
    });
    assert.deepEqual(report,{wide:[],overlap:false},'width '+width+' '+JSON.stringify(report));
  }
  try{
    for(const lang of ['en','zh']){
      await p.goto(root+'?lang='+lang+'#skydio',{waitUntil:'domcontentloaded'});
      await ready();await tick(0);
      assert.equal(await at(scene).inputValue(),'skydio');
      await click('.step');await tick(0);
      assert.equal(await at('.exec-bar').getAttribute('data-operations'),'1');
      for(let i=0;i<11;i++)await click('.step');
      await tick(0);
      assert.equal(await at('.x2-mix output').first().textContent(),'8.65');
      assert.equal(await at('.x2-mix b').first().textContent(),'0.00');
      await click('.step');await tick(1);
      assert.equal(await at('.x2-mix b').first().textContent(),'8.65');
      await click('[data-seek="41"]');await tick(41);
      assert.match(await at('.rv-row.on code').textContent(),/pitch = 9/);
      assert.equal(await at('[data-arm="3"] output').textContent(),'-6.35');
      assert.equal(await at('[data-arm="3"] b').textContent(),'0.00');
      await shot('kick-'+lang);
      await click('.exec-button');
      const ops=at('.exec-list li button');
      assert.equal(await ops.count(),13);
      assert.match(await ops.nth(12).textContent(),/integrate.*mj_step/);
      await ops.nth(8).click();await tick(40);
      await click('.step');await tick(40);
      assert.match(await at('.rv-row.on code').textContent(),/rear =/);
      await click('.x2-tick');await tick(41);
      await click('.rv-prev');await tick(40);
      await click('[data-seek="66"]');await tick(66);
      assert.match(await at('.rv-row.on code').textContent(),/coast: pitch/);
      await shot('coast-'+lang);
      await click('[data-seek="81"]');await tick(81);
      assert.equal(await at('[data-arm="4"] b').textContent(),'13.00');
      await click('.rv-row.on button');
      assert.equal(await at('.rv-guide .rv-hot').count(),1);
      await click('[data-version=raw]');assert.match(await at('.rv-raw pre').textContent(),/function\* control/);
      await at('.rv-rawbar select').selectOption('trial.js');
      assert.match(await at('.rv-raw pre').textContent(),/mj_step/);
      await click('[data-version=trace]');
      await click('.x2-force');await click('.x2-view');await click('.x2-home');
      await at('.x2-cycle').selectOption('3');await tick(641);
      await click('[data-seek="300"]');await tick(900);
      for(const h of [30,100,10]){
        await at('.x2-start').selectOption(String(h));await tick(0);
        await click('.rv-end');await tick(1200);
        assert.equal(await at('.x2-stats b').nth(1).textContent(),'4.000');
      }
      await click('.enlarge');await click('.enlarge');
      for(const w of [1440,1100,980,899,680,525,390,340,320])await check(w);
      await shot('phone-'+lang);
      await click('.toggle');
      await p.waitForFunction(()=>+document.querySelector('.bench').dataset.tick>=5);
      await click('.toggle');
      const held=await at('.bench').getAttribute('data-tick');
      await p.waitForTimeout(100);await tick(held);
      await click('.reset');await tick(0);
      await check(1280);
      await at(scene).selectOption('double');
      await p.waitForFunction(()=>location.hash==='#envpool');
      assert(!new URL(p.url()).searchParams.has('height'));
      await p.waitForSelector('.pool-scene select:enabled');
      await at(scene).selectOption('skydio');
      await ready();assert.equal(new URL(p.url()).hash,'#skydio');
      console.log(lang,'branch, forces, review, playback, 3 heights, 9 widths, return from double pendulum');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
