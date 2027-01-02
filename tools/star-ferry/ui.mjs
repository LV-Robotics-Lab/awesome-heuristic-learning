import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
try{
  const p=await browser.newPage({reducedMotion:'reduce'});
  p.setDefaultTimeout(12000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const root=p.locator('.star-ferry');
  for(const width of [1370,375,320]){
    await p.setViewportSize({width,height:980});
    const url=new URL('?sfRoute=997&sfTurn=25#star-ferry',base);
    if(width===375)url.searchParams.set('lang','zh');
    await p.goto(url.href);
    await p.waitForSelector('.star-ferry[data-turn="25"][data-proposal="4"][data-choice="6"]');
    const grid=await root.locator('.sf-view').boundingBox();
    assert.ok(grid.width>235&&grid.height>168);
    assert.ok(await root.locator('.sf-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
    await root.locator('.sf-steps button').first().click();
    assert.equal(await root.locator('.sf-steps button').first().getAttribute('aria-pressed'),'true');
    await root.locator('.exec-button').click();
    assert.equal(await root.locator('.exec-list li').count(),13);
    assert.match(await root.locator('.exec-list li button').nth(3).textContent(),/extend › reward ×7/);
    assert.match(await root.locator('.exec-list li button').nth(4).textContent(),/extend › neighbors/);
    await root.locator('.exec-list li button').nth(4).click();
    assert.equal(await root.getAttribute('data-op'),'4');
    for(const mode of ['guide','raw','trace'])await root.locator('[data-version="'+mode+'"]').click();
    for(const id of [1,2,3,4,997,1477,2352,2414]){
      await root.locator('.sf-route').selectOption(String(id));
      await root.locator('.rv-end').click();
      await p.waitForSelector('.star-ferry[data-turn="30"][data-done=true]');
      assert.equal(await root.getAttribute('data-op'),'8');
      assert.equal(await root.locator('.exec-bar').getAttribute('data-operations'),'9');
      assert.equal(await root.getAttribute('data-cursor'),'379');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Star Ferry · eight complete routes at three viewport sizes');
}finally{await browser.close()}
