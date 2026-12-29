// Control the same UI as a visitor. Scores are compared outside the browser.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const ledger=JSON.parse(readFileSync(new URL('./classic-returns.json',import.meta.url)));
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader']});
try{
  console.log('Chromium',browser.version());
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?env=acro&policy=tree#classic',base).href);
  await page.locator('.classic canvas').waitFor();
  const controls=page.locator('.cl-controls select');
  assert.equal(await controls.nth(1).inputValue(),'tree');
  for(const [key,reference] of Object.entries(ledger)){
    const [env,version]=key.split('-');
    await controls.first().selectOption(env);
    await controls.nth(1).selectOption(version);
    const rows=await page.evaluate(()=>{
      const seed=document.querySelectorAll('.cl-controls select')[2];
      return Array.from(seed.options,option=>{
        seed.value=option.value;
        seed.dispatchEvent(new Event('change'));
        document.querySelector('.cl-legend button').click();
        const count=parseInt(document.querySelector('.stage-head .elapsed').textContent);
        const score=Number([...document.querySelectorAll('.measure b')].at(-1).textContent);
        return [count,score];
      });
    });
    assert.equal(rows.length,50);
    assert.deepEqual(rows,reference);
    console.log(key,rows.length,'matches, mean return',rows.reduce((s,a)=>s+a[1],0)/rows.length);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
