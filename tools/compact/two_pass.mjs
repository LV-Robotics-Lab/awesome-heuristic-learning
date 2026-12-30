// Confirm both passes on the page using pixels from the official test split.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const host=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome'});
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const q=s=>page.locator(s);
  for(const [sample,truth,first,final,lang] of [[2118,6,0,6,'en'],[245,3,3,7,'zh']]){
    await page.goto(new URL(`?lang=${lang}&model=86&sample=${sample}#mnist`,host).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(n=>document.querySelector('.d-number')?.value===String(n)&&
      document.querySelectorAll('.d-model button .d-result:not([hidden])').length===10,sample,{timeout:45000});
    const predictions=(await q('.d-result').allTextContents()).map(Number);
    assert.equal(predictions[9],final);
    if(sample===2118)assert.ok(predictions.slice(0,9).every(x=>x===0));
    for(let i=0;i<24;i++){
      const line=Number(await q('.d-display').getAttribute('data-line'));
      if(line===12)break;
      if(line===9)assert.ok((await q('.d-display').getAttribute('aria-description')).endsWith('· '+first));
      await q('.bench .step').click();
    }
    assert.equal(await q('.d-display').getAttribute('data-line'),'12');
    assert.ok((await q('.d-display').getAttribute('aria-label')).endsWith(' '+final));
    assert.ok((await q('.d-display').getAttribute('aria-description')).endsWith('· '+first));
    for(const width of [1366,1024,865,801,390,320]){
      await page.setViewportSize({width,height:900});
      await page.waitForTimeout(180);
      const result=await page.evaluate(()=>{
        const el=s=>document.querySelector(s);
        const boxes=[...el('.d-model').children].map(b=>b.getBoundingClientRect());
        const overflow=[el('.stage-head'),el('.hp-digit'),el('.d-tools'),el('.d-model'),...el('.d-model').children].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.className,e.scrollWidth,e.clientWidth]);
        return {picker:el('.digit-picker').clientWidth,rows:new Set(boxes.map(b=>b.top)).size,overflow,height:el('.d-display').clientHeight};
      });
      if(dir)await q('.bench').screenshot({path:dir+'/'+lang+'-'+width+'.png'});
      console.log(lang,width,sample,truth,first,final,JSON.stringify(result));
      assert.deepEqual(result.overflow,[]);
      assert.equal(result.rows,2);
      assert.ok(result.picker>=50);
      assert.ok(result.height>=195);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
