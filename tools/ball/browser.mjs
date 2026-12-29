// Exercise both stopping conditions through the shipped UI and check every state.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2] || 'http://127.0.0.1:4198/');
const browser = await chromium.launch({channel:process.env.HP_BROWSER || undefined,
  args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(45000);
  for(const [lang,width,first] of [['zh',375,10],['en',1440,20]]){
    await page.setViewportSize({width,height:884});
    await page.goto(new URL('?lang='+lang+(first===20?'&duration=20':'')+'#ball',base).href,
      {waitUntil:'domcontentloaded'});
    const select = page.locator('.duration select');
    await page.locator('.duration select:enabled').waitFor();
    assert.equal(await select.inputValue(),String(first));
    for(const n of [first,30-first]){
      if(n!==first) await select.selectOption(String(n));
      const finish = page.locator('.pool-finish');
      await finish.click();
      await finish.waitFor({state:'hidden'});
      const turns = await page.locator('.measure b').first().innerText();
      const time = await page.locator('.elapsed').innerText();
      console.log(lang,width,time,turns);
      assert.equal(turns,n===10?'2.79':'5.76');
      assert.ok(time.includes(n+'.000'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth),0);
    }
    await page.locator('.version [data-version="raw"]').click();
    assert.ok((await page.locator('.compact').innerText()).includes('8go.7,;GG[LI)'));
    await page.locator('.reset').click();
    await page.waitForFunction(()=>document.querySelector('.measure b')?.innerText==='0.00');
    await page.locator('.step').click();
  }
  // Hash the actual time and complete ctrl/qpos/qvel arrays in order.
  const key = await page.evaluate(async()=>{
    const {load} = await import('./lab/ball/index.js?v=revo');
    const d = await load({options:{duration:20}});
    try {
      const steps = new Float64Array(10000*77);
      for(let i=0;i<10000;i++){
        const it = d.tick();
        let z;
        do { z=it.next(); } while(!z.done);
        if(z.value!==(i===9999))throw Error('Unexpected stop at '+i);
        steps[i*77]=d.data.time;
        steps.set(d.data.ctrl,77*i+1);
        steps.set(d.data.qpos,77*i+22);
        steps.set(d.data.qvel,77*i+50);
      }
      const hash = await crypto.subtle.digest('SHA-256',steps);
      return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    } finally {d.model.delete()}
  });
  assert.equal(key,'89f963d6291b7670304f3183eaaf6a2db0ab4fd4dc2ea478f179105d705cda6a');
  assert.deepEqual(errors,[]);
  console.log('All 10,000 frames match native Python',key);
} finally {
  await browser.close();
}
