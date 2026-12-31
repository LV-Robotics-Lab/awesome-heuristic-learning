// node ui.cjs http://127.0.0.1:4292/
const {chromium}=require('playwright'),assert=require('node:assert/strict');

async function run(base){
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const p=await browser.newPage({viewport:{width:1430,height:920},reducedMotion:'reduce'});
    p.setDefaultTimeout(80000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const g='.bench.go2-hits',obj=p.locator(g),q=s=>obj.locator(s);
    const click=s=>q(s).click(),wait=s=>p.waitForSelector(g+s);
    const at=k=>wait('[data-tick="'+k+'"]'),pos=i=>wait('[data-visit="'+i+'"]');
    const load=async params=>{
      await p.goto(new URL('?walk=hits&'+params+'#go2',base).href,{waitUntil:'domcontentloaded'});
      await wait('[data-ready="true"]');
    };
    const finish=async (k,reason)=>{
      await click('.rv-end');await wait('[data-done="true"]');
      assert.equal(await obj.getAttribute('data-tick'),String(k));
      assert.equal(await obj.getAttribute('data-reason'),reason);
      assert.equal(await q('.rv-seek').inputValue(),String(k));
      console.log(reason,k,await q('.hit-stat b').first().textContent());
    };
    await load('test=course&seed=90031000');
    await at(0);
    assert.equal(await q('.hit-scene canvas').getAttribute('data-engine'),'webgl2');
    await click('.step');await pos(0);
    assert.equal(await q('.rv-seek').inputValue(),'0');
    await click('.step');await pos(1);
    await click('.hit-tick');await at(1);
    assert.equal(await q('.rv-seek').inputValue(),'1');
    await click('.toggle');await p.waitForFunction(()=>+document.querySelector('.go2-hits').dataset.tick>8);
    await click('.toggle');await wait(':not(.playing)');
    for(const [i,k] of [1435,2641,3931].entries()){
      await click('[data-stop="'+(i+1)+'"]');await at(k);
      assert.equal(await q('[data-stop="'+(i+1)+'"]').getAttribute('data-hit'),'contact');
      assert.equal(await obj.getAttribute('data-line'),'187');
      await click('.exec-button');await q('.exec-list').waitFor();
      const rows=q('.exec-list li button');
      assert(await rows.count()>210);
      const writes=q('.exec-list li button b').filter({hasText:/^L75$/});
      assert.equal(await writes.count(),12);
      await rows.first().click();await pos(0);
      assert.equal(await q('.rv-seek').inputValue(),String(k-1));
      await click('.hit-tick');await at(k);await wait('[data-line="187"]');
    }
    await click('[data-version=raw]');await q('.rv-raw pre').waitFor();
    assert.match(await q('.rv-raw pre').textContent(),/mj_contactForce|void tick/);
    await click('[data-version=guide]');await q('.rv-guide').waitFor();
    await click('[data-version=trace]');await click('.hit-scope');
    await finish(4795,'pass');await click('.rv-prev');await at(4794);
    await click('.reset');await at(0);
    await click('.hit-info');await click('[data-case="1"]');await wait('[data-ready="true"]');
    await finish(2042,'tilt');
    await click('.hit-info');await click('[data-case="2"]');await wait('[data-ready="true"]');
    await finish(4404,'finish');
    for(const width of [1024,820,390,320]){
      await p.setViewportSize({width,height:870});
      await p.waitForFunction(()=>document.body.scrollWidth<=innerWidth+1);
      for(const sel of ['.hit-scene canvas','.toggle','.step','.hit-meter','.hit-info','.hit-world']){
        const r=await q(sel).boundingBox();
        assert.ok(r&&r.x>=-1&&r.x+r.width<=width+1,sel+' '+width);
      }
    }
    await load('lang=zh&test=unitree&seed=90031000');
    await q('.hit-camera').selectOption('lane');await click('.hit-center');
    await click('.rv-end');await wait('[data-reason="pass"]');
    assert.equal(await q('.hit-tag').textContent(),'通过');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
