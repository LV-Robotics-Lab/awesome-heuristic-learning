// Test the full static gallery on localhost. A local author checkout is optional.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {browserRun} from './serve.mjs';

const [shots,originalFile]=process.argv.slice(2);
if(shots)mkdirSync(shots,{recursive:true});
await browserRun(async(page,base)=>{
  page.setDefaultTimeout(6500);
  const shell=page.locator('.bench.ethanol-window'),el=s=>shell.locator(s),errors=[];
  const shot=async name=>{if(shots)await shell.screenshot({path:shots+'/'+name+'.png'})};
  page.on('pageerror',e=>errors.push(e.message));
  const waitId=async()=>shell.locator('.toggle:enabled').waitFor({timeout:12000});
  const finish=async()=>{
    if(await el('.rv-end').isEnabled())await el('.rv-end').click();
    await page.locator('.ethanol-window[data-done="true"]').waitFor();
  };
  const seek=async value=>el('.rv-seek').evaluate((slider,n)=>{
    slider.value=n;slider.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  async function sizes(lang){
    for(const width of [1460,1200,900,830,799,390,340,320]){
      await page.setViewportSize({width,height:942});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const over=await shell.evaluate(el=>{
        const queries=['.stage-head','.ew-pager','.ew-wrap','.ew-row','.ew-optics','.ew-scale','.ew-stats','.ew-credit','.ew-stats output','.version','.tools','.measure','.editor-head'];
        const errors=queries.flatMap(s=>[...el.querySelectorAll(s)].filter(n=>n.clientWidth>0&&
          (n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2)).map(n=>[s,n.clientWidth,n.scrollWidth,n.clientHeight,n.scrollHeight]));
        if(el.querySelector('.ew-bottle').clientWidth<63)errors.push('small bottle');
        if(el.querySelector('.ew-plot').clientWidth<146)errors.push('small plot');
        if(el.querySelector('.ew-plot').clientHeight<110)errors.push('short plot');
        const v=el.querySelector('.scrollcode').getBoundingClientRect();
        const row=el.querySelector('.rv-row.on').getBoundingClientRect();
        if(row.bottom>v.bottom+1||row.top<v.top-1)errors.push(['active',row.top-v.top,row.bottom-v.bottom]);
        return errors;
      });
      console.log(lang,width,JSON.stringify(over));
      if([1460,900,390,320].includes(width))await shot(lang+width);
      if(over.length)errors.push({lang,width,over});
    }
    await page.setViewportSize({width:1460,height:942});
  }

  for(const lang of ['en','zh']){
    if(originalFile&&lang==='en'){
      await page.route('**/media/sources/ethanol-ridge958.py',route=>route.fulfill({path:originalFile}));
    }else await page.unroute('**/media/sources/ethanol-ridge958.py');
    await page.goto(base+'/'+(lang==='en'?'':'?lang=zh')+'#ethanol-window');
    try{await waitId()}catch(err){
      console.log(await page.evaluate(()=>[location.href,document.querySelector('.rv-wait')?.innerText,document.querySelector('#showcase')?.innerText.slice(-240)]));
      throw err;
    }
    assert.equal(await page.locator('.lab-tabs [href="#evolved-nir"][aria-current]').count(),1);
    assert.equal(await page.locator('.lab-tabs [href="#ethanol-window"]').count(),0);
    await el('.speed select').selectOption('4');
    await page.waitForSelector('.rv-row[data-pos="8"].on');
    await el('.toggle').click();
    assert.equal(await el('.ew-sticker').textContent(),'?');
    const stop=Number(await shell.getAttribute('data-cursor'));
    await shot(lang+'-partial');
    await el('.step').click();
    await page.waitForSelector('.ethanol-window[data-cursor="'+(stop+1)+'"]');
    await finish();
    assert.equal(await el('.ew-score').textContent(),'479 / 500');
    assert.equal(await el('.rv-count').textContent(),'57 / 57');
    await sizes(lang);
    await el('.ew-weights').click();
    assert.equal(await el('.ew-table tbody tr').count(),470);
    await shot(lang+'-weights');
    await el('.ew-close').click();
    await el('.ew-results').click();
    assert.equal(await el('.ew-grid button').count(),500);
    assert.equal(await el('.ew-grid [data-ok="false"]').count(),21);
    await shot(lang+'-results');
    await el('.ew-grid [data-ok="false"]').first().click();
    await finish();
    assert.equal(await el('.ew-verdict').getAttribute('data-ok'),'false');
    await seek(0);assert.equal(await el('.ew-true').textContent(),'—');
    await seek(56);
    await el('[data-version="guide"]').click();
    assert.equal(await el('.rv-guide section').count(),11);
    await el('[data-version="raw"]').click();
    assert.equal(await el('.rv-raw select').inputValue(),originalFile&&lang==='en'?'ridge958.py':'fit.js');
    await shot(lang+'-source');
    await el('[data-version="trace"]').click();
    await el('.reset').click();
    assert.equal(await el('.ew-amount').textContent(),'—');
    assert.equal(await el('.ew-sticker').textContent(),'?');
    await el('.ew-sample').selectOption('499');
    await finish();
    assert.equal(await el('.ew-sample').inputValue(),'499');
    await el('.ew-next').click();await finish();
    assert.equal(await el('.ew-sample').inputValue(),'0');
    await el('.ew-dataset').selectOption('tecator');
    await page.locator('.evolved-nir .nr-dataset:enabled option[value="ethanol"]').waitFor({state:'attached'});
    await page.locator('.evolved-nir .nr-dataset').selectOption('ethanol');
    await waitId();
  }
  assert.deepEqual(errors,[]);
});
