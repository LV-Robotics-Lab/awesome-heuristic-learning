// Real worker, source fetch, signed inputs and user controls.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4216/';
const screen=process.env.SNAPSHOTS;
if(screen)await mkdir(screen,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1360,height:920},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  const $=q=>p.locator('.bench '+q);
  const snap=async id=>{if(screen)await p.locator('.bench').screenshot({path:screen+'/'+id+'.png'})};
  const ready=async ()=>{
    await $('.step:enabled').waitFor({timeout:120000});
    await $('.exec-bar[data-cycle]').waitFor();
  };
  const finish=async ()=>{
    await $('.pool-finish').click();
    await $('.pool-finish').waitFor({state:'hidden',timeout:120000});
    return $('.measure').innerText();
  };
  for(const zh of [false,true]){
    const url=new URL((zh?'?lang=zh':'')+'#kori-five',base);
    await p.goto(url.href);
    await ready();
    assert.equal(await $('.table-revision').inputValue(),'push');
    assert.equal(await $('.table-layout option').count(),300);
    for(const w of [320,375,820,1360]){
      await p.setViewportSize({width:w,height:982});
      await snap((zh?'zh':'en')+'-'+w);
      assert.ok(await $('.stage-head').evaluate(h=>h.scrollWidth<=h.clientWidth+1));
    }
    await $('.kori-jump').click();
    await p.waitForFunction(()=>document.querySelector('.bench .kori-indicator')?.textContent.includes('0.4'),null,{timeout:120000});
    await ready();
    const marker=await $('.elapsed').innerText();
    assert.equal(parseFloat(marker),28.5);
    const cycle=await $('.exec-bar').getAttribute('data-cycle');
    assert.equal(+(cycle),570);
    assert.equal(await $('.kori-jump').isVisible(),false);
    await snap(zh?'zh-pre':'en-pre');
    await $('.toggle').click();
    await p.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed').innerText)>29.22);
    await $('.toggle').click();
    await snap(zh?'zh-push':'en-push');
    const measured=await finish();
    assert.match(measured,/Pass|通过/);
    await snap(zh?'zh-feedback':'en-feedback');
    await $('.reset').click();
    await $('.kori-jump:enabled').waitFor();
    assert.equal(parseFloat(await $('.elapsed').innerText()),0);
    await $('.table-revision').selectOption('replay');
    await ready();
    const replay=await finish();
    assert.match(replay,/Miss|未通过/);
    await snap(zh?'zh-replay':'en-replay');
    console.log(zh?'zh':'en',cycle,measured.replaceAll('\n',' '),replay.replaceAll('\n',' '));
    if(!zh){
      for(const task of ['cube','pen','airpods']){
        await $('.table-task').selectOption(task);
        await ready();
        assert.equal(await $('.table-revision').inputValue(),'control');
        await snap(task+'-start');
        assert.match(await finish(),/Pass/);
        await snap(task+'-final');
      }
      await $('.table-revision').selectOption('strong');
      await ready();
      assert.equal(await $('.table-layout option').count(),80);
      await $('.table-layout').selectOption('80');
      await ready();
      await $('.table-revision').selectOption('clean');
      await ready();
      assert.equal(await $('.table-layout').inputValue(),'80');
      await finish();
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
