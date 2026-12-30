import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome'});
const base=process.argv[2]||'http://127.0.0.1:4176/';
try{
  const page=await browser.newPage({viewport:{width:1350,height:890},reducedMotion:'reduce'});
  const q=sel=>page.locator('#lab '+sel);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',msg=>{if(msg.type()==='warning')console.log(msg.text().slice(0,161))});
  page.setDefaultTimeout(20000);
  const shots=process.env.SNAPSHOTS;
  if(shots)mkdirSync(shots,{recursive:true});
  async function save(label){if(shots)await q('.bench').screenshot({path:shots+'/'+label+'.png'})}
  const step=async n=>{for(let i=0;i<n;i++)await q('.step').click()};
  const tick=()=>q('.ink396').getAttribute('data-step');
  async function size(width){
    await page.setViewportSize({width,height:890});
    await page.waitForTimeout(80);
    const a=await page.evaluate(()=>[...document.querySelectorAll('#lab .stage-head,#lab .ink-classes,#lab .ink-more,#lab .ink-inspect,#lab .ink396,#lab .d-dataset,#lab .measure')]
      .filter(e=>e.clientHeight&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)).map(e=>[e.className,e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight]));
    assert.deepEqual(a,[],'width '+width+' '+JSON.stringify(a));
    assert(await q('.digit-picker').isVisible());
  }
  for(const lang of ['en','zh']){
    await page.goto(new URL('?lang='+lang+'&ink=4&draw=0&digit=6#ink396',base).href,{waitUntil:'domcontentloaded'});
    await q('.ink396').waitFor();
    assert.equal(await q('.digit-picker').inputValue(),'ink396');
    assert.equal(await tick(),'start');
    await step(3);
    assert.equal(await tick(),'noise');
    assert.equal(await q('.ink-bytes').innerText().then(s=>s.replace(/\s/g,'').length),9);
    await step(17);
    assert.equal(await tick(),'curve');
    assert.equal(await q('.listing .target-active').innerText(),'*0AexrWLS');
    assert.match(await q('.watch').innerText(),/9 → 54/);
    await q('.listing .statement').nth(1).click();
    assert.match(await q('.listing .payload').innerText(),/42 48 65 101 120 114 87 76 83/);
    await q('.listing .statement').nth(1).click();
    await save(lang+'-curve');
    await step(2);
    assert.equal(await tick(),'distance');
    await step(1);
    assert.equal(await tick(),'image');
    await save(lang+'-image');
    for(const width of [1250,1024,820,540,414,375,320]){
      await size(width);
      if(width===320||width===820)await save(lang+'-'+width);
    }
    assert.match(await q('.measure').innerText(),/0\.94675/);
    await q('.ink-model').selectOption('2');
    await q('.ink396[data-step="image"]').waitFor();
    assert.match(await q('.measure').innerText(),/0\.93055/);
    await q('.ink-model').selectOption('4');
    await q('.ink396[data-step="image"]').waitFor();
    assert.match(await q('.measure').innerText(),/0\.94613/);
    await q('[data-version="raw"]').click();
    assert((await q('.compact').innerText()).includes('zoom('));
    await q('[data-version="trace"]').click();
    await q('.ink-classes button').nth(9).click();
    await q('.ink-prev').click();
    await q('.ink396[data-step="image"]').waitFor();
    const url=new URL(page.url());
    assert.equal(url.searchParams.get('digit'),'9');
    assert.equal(url.searchParams.get('draw'),'99');
    await q('.digit-picker').selectOption('mnist');
    await q('.hp-digit').waitFor({timeout:50000});
    assert.equal(new URL(page.url()).searchParams.has('draw'),false);
    for(const w of [320,375,484,840,1350])await size(w);
    await q('.digit-picker').selectOption('ink396');
    await q('.ink396').waitFor();
    assert.equal(await page.locator('.lab-tabs [aria-current="page"]').first().getAttribute('href'),'#mnist');
    console.log(lang,'pass');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
