import {local} from './local.mjs';
import assert from 'node:assert/strict';
const app=await local(),page=app.page;
page.setDefaultTimeout(24000);
await page.emulateMedia({reducedMotion:'reduce'});
const $=s=>page.locator('.bench '+s);
const ready=()=>$('.toggle:enabled').waitFor();
async function inspectLayout(width){
  await page.setViewportSize({width,height:920});
  const overlaps=await page.evaluate(()=>{
    const rect=el=>el.getBoundingClientRect();
    const nodes=[...document.querySelectorAll('.stage-head select,.stage-head .elapsed,.dyno-probes,.stage .home,.pool-finish,.g1-inspect,.measure>span')].filter(el=>el.offsetWidth&&el.offsetHeight);
    const stage=rect(document.querySelector('.stage'));
    const errors=[];
    for(const [i,a] of nodes.entries()){
      const r=rect(a);
      if(r.x<stage.x-1||r.right>stage.right+1)errors.push(a.className+" out "+JSON.stringify([r.left,r.right,stage.x,stage.right]));
      for(const b of nodes.slice(i+1)){
        const s=rect(b);
        if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+2&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+2)
          errors.push(a.className+' + '+b.className);
      }
    }
    return errors;
  });
  assert.deepEqual(overlaps,[],'layout at '+width+'px '+overlaps);
}
try{
  for(const lang of ['en','zh']){
    await page.goto(app.origin+'/index.html?lang='+lang+'#dyno-g1');
    await ready();
    assert.equal(await $('.g1-skill').inputValue(),'19');
    assert.equal(await $('.g1-raceSeed option').count(),20);
    assert.equal(await $('.g1-race option').count(),4);
    assert.equal(await $('.program-size').innerText(),'5,001 B');
    await $('.g1-raceSeed').selectOption('119');await ready();
    for(const name of ['sonnet','opus','fable','haiku']){
      if(name!=='sonnet'){await $('.g1-race').selectOption(name);await ready()}
      assert.equal(await $('.g1-raceSeed').inputValue(),'119');
      await $('.g1-inspect').click();await ready();
      const chosen=await $('.listing .on .statement code').innerText();
      assert.match(chosen.toLowerCase(),/knee|send_leg/);
      await $('.exec-button').click();
      assert.match(await $('.exec-list').innerText(),/turn_left_knee/);
      await $('.exec-button').click();
      await $('[data-version="guide"]').click();
      assert.match(await $('.guide-text').innerText(),/20/);
      await $('[data-version="raw"]').click();
      await $('.g1-files select').selectOption('1');
      assert.match(await $('.compact').textContent(),/mj_step\(m, d\)/);
      await $('.g1-files select').selectOption('0');
      assert.match(await $('.compact').textContent(),/fn main\(\)/);
      await $('[data-version="trace"]').click();
      await $('.step').click();
      for(const width of [1440,880,390,340])await inspectLayout(width);
      if(process.env.CAPTURE&&name==='opus')await page.locator('.bench').screenshot({path:process.env.CAPTURE+'/'+lang+'.png'});
      await $('.pool-finish').click();await ready();
      assert.match(await $('.measure').innerText(),name==='haiku'?/Fall|跌倒/:/Finished|完赛/);
      await $('.reset').click();
      await page.waitForFunction(()=>document.querySelector('.elapsed')?.textContent==='0.000 s');
      await page.setViewportSize({width:1440,height:920});
      console.log(lang,name,'ok');
    }
    await $('.g1-skill').selectOption('0');
    await page.waitForURL(/#g1walk$/);
    assert.equal(new URL(page.url()).searchParams.has('race'),false);
    assert.equal(new URL(page.url()).searchParams.has('raceSeed'),false);
  }
  assert.deepEqual(app.errors,[]);
}finally{await app.close()}
