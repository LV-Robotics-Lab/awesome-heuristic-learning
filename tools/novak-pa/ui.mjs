import {local} from '../dyno/local.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';

const out=resolve(process.argv[2]);
mkdirSync(out,{recursive:true});
const test=await local();
const {page,origin}=test;
page.setDefaultTimeout(120000);
async function until(kind){
  await page.waitForFunction(k=>document.querySelector('.rv-wait small')||
    document.querySelector('.novak-jepa')?.dataset.nfEvent===k,kind);
  const error=await page.locator('.rv-wait small').allTextContents();
  assert.deepEqual(error,[]);
}
async function measure(version,lang){
  const id=await page.locator('.nf-foam').inputValue();
  assert.equal(id,version);
  for(const width of [1440,1040,768,390,330]){
    await page.setViewportSize({width,height:width<500?900:960});
    await page.waitForTimeout(230);
    const state=await page.evaluate(()=>{
      const $=s=>document.querySelector(s);
      const check=['.stage-head','.nf-menu','.nf-rail','.nf-progress','.nf-observed'];
      const clipped=check.filter(s=>$(s).scrollWidth>$(s).clientWidth+1);
      const header=$('.stage-head').getBoundingClientRect();
      const overlaps=[...$('.stage-head').children].filter(el=>{
        const rect=el.getBoundingClientRect();
        return rect.bottom>header.bottom+1||rect.top<header.top-1||rect.left<header.left-1||rect.right>header.right+1;
      }).map(el=>el.className);
      const row=$('.rv-row.on');
      return {clipped,overlaps,statement:row?.dataset.number,file:row?.dataset.source,
        stage:$('.novak-jepa').dataset.nfEvent,label:$('.nf-title').textContent};
    });
    console.log(version,lang,width,JSON.stringify(state));
    if(width===390||width===1440||state.clipped.length||state.overlaps.length){
      await page.locator('.novak-jepa').screenshot({path:join(out,version+lang+width+'.png')});
    }
    assert.ok(state.statement&&state.file);
    assert.deepEqual(state.clipped,[]);
    assert.deepEqual(state.overlaps,[]);
  }
  await page.setViewportSize({width:1440,height:940});
}
try{
  for(const lang of ['en','zh']){
    await page.goto(origin+'/?lang='+lang+'&foam=pa&seed=100&cue=retry#novak-jepa');
    await until('update');
    await measure('pa',lang);
    assert.equal(await page.locator('.rv-row.on').getAttribute('data-number'),'161');
    await page.locator('.nf-record').click();
    assert.equal(await page.locator('button.nf-comp').count(),20);
    await page.locator('.nf-nav button').click();
    await page.locator('[data-nf="colors"]').click();
    await page.locator('.nf-jump').selectOption('fit');
    await until('fit');
    await page.locator('.novak-jepa').screenshot({path:join(out,'fit-'+lang+'.png')});
    await page.locator('[data-nf="arm"]').click();
    await page.locator('.nf-jump').selectOption('grip');
    await until('contact');
    await page.locator('.step').click();
    await until('restore');
    await page.locator('.nf-jump').selectOption('end');
    await until('done');
    await page.locator('[data-nf="score"]').click();
    await page.locator('.novak-jepa').screenshot({path:join(out,'score-'+lang+'.png')});
    await page.locator('.nf-foam').selectOption('jepa');
    await page.waitForFunction(()=>!location.search.includes('foam=')&&!location.search.includes('cue='));
    await page.waitForSelector('.nf-seed:enabled');
    await page.locator('.nf-jump').selectOption('plan');
    await until('plan');
    await measure('jepa',lang);
    await page.locator('.nf-foam').selectOption('pa');
    await page.waitForFunction(()=>location.search.includes('foam=pa'));
    await page.waitForSelector('.nf-seed:enabled');
  }
  assert.deepEqual(test.errors,[]);
}finally{await test.close()}
