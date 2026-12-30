// Exercise the integrated page and the production worker through the controls.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {start} from './chrome.mjs';
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const out=process.argv[3]?.startsWith('--')?null:process.argv[3];
const local=process.argv.includes('--local');
if(out)mkdirSync(out,{recursive:true});
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1366,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(28000);
  const demo=page.locator('.bench.fetch-arm');
  const item=selector=>demo.locator(selector);
  const click=selector=>item(selector).click();
  const watch=async(selector,text)=>page.waitForFunction(([q,value])=>document.querySelector('.bench.fetch-arm '+q)?.textContent.includes(value),[selector,text]);
  const snap=async name=>{if(out)await demo.screenshot({path:join(out,name+'.png')})};
  async function ready(){
    await item('.fetch-state').waitFor();
    await watch('.elapsed','0.000');
    const task=await item('.table-task').inputValue();
    const single=await item('.table-revision').inputValue()==='single';
    assert.equal(await item('.table-layout option').count(),single?52:task==='slide'?512:128);
    assert.equal(await item('.table-source').inputValue(),'kori-fetch');
    assert.equal(await item('canvas.robot-view').count(),1);
  }
  async function trial(key,value){
    await item('.table-'+key).selectOption(value);
    await ready();
    assert.equal(new URL(page.url()).searchParams.get(key),value);
    assert.equal(await item('.table-'+key).inputValue(),value);
  }
  async function fit(width){
    await page.setViewportSize({width,height:844});
    await demo.scrollIntoViewIfNeeded();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const ok=await demo.evaluate(panel=>{
      const fits=e=>e.scrollWidth<=e.clientWidth+1;
      const r=s=>panel.querySelector(s).getBoundingClientRect();
      const left=r('.pool-finish'),middle=r('.fetch-jump'),right=r('.home');
      return [fits(document.documentElement),fits(panel),fits(panel.querySelector('.stage-head')),
        left.right<middle.left,middle.right<right.left,r('.fetch-state').right<r('.fetch-angle').left,
        r('canvas').width>250,Math.abs(r('.viewport').width-r('canvas').width)<2];
    });
    assert.ok(ok.every(Boolean),'Overflow at '+width+' '+ok);
  }
  async function finish(hits,first,ok){
    await click('.pool-finish');await watch('.elapsed','2.000');
    const values=await item('.measure b').allTextContents();
    assert.equal(values[1],first<0?'–':String(first));
    assert.match(values[2],ok?/Pass|成功/:/Miss|未达标/);
    const status=await item('.fetch-state').innerText();
    assert.ok(status.includes(' '+hits+' '),JSON.stringify({hits,status}));
    assert.equal(await item('.fetch-state.reached').count(),Number(ok));
    assert.equal(await item('.step').isDisabled(),true);
    assert.doesNotMatch(await item('.measure').innerText(),/NaN|Infinity/);
  }
  async function inspect(task,axis=false){
    await click('.exec-button');
    const path=await item('.exec-list').innerText();
    assert.match(path,new RegExp('Controller\\.__call__ › '+task));
    assert.equal(path.includes(' › axis_push'),axis);
    assert.ok(path.includes(' › goto'));
    assert.match(path,/env\.step › _set_action › mocap_set_action/);
    assert.match(path,/mj_step\s*×\s*20/);
    assert.doesNotMatch(path,/NaN|Infinity/);
    await click('.exec-button');
  }
  async function checkpoint(time,label){
    await click('.fetch-jump');await item('.fetch-jump').waitFor({state:'hidden'});
    assert.equal(await item('.elapsed').innerText(),time);
    assert.match(await item('.fetch-state').innerText(),label);
    await page.waitForTimeout(125);
    assert.equal(await item('.elapsed').innerText(),time);
    for(const width of [320,1366]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const boxes=await item('.watch output,.exec-path').evaluateAll(nodes=>nodes.map(e=>[
        e.textContent,e.scrollWidth<=e.clientWidth+1,e.scrollHeight<=e.clientHeight+1]));
      assert.ok(boxes.length===2&&boxes.every(([,wide,tall])=>wide&&tall),JSON.stringify(boxes));
    }
  }
  for(const lang of ['en','zh']){
    const query='?task=slide&layout=15&revision=8&lang='+lang+(local?'&fetchAssets=local':'');
    await page.goto(base+query+'#kori-fetch');
    await ready();
    for(const width of [320,390,834,1366]){
      await fit(width);await snap('slide-'+lang+'-'+width);
    }
    const canvas=item('canvas.robot-view');
    await demo.scrollIntoViewIfNeeded();
    const initial=await canvas.screenshot(),box=await canvas.boundingBox();
    await page.mouse.move(box.x+230,box.y+160);await page.mouse.down();
    await page.mouse.move(box.x+380,box.y+188,{steps:5});await page.mouse.up();
    const orbit=await canvas.screenshot();
    assert.ok(!orbit.equals(initial),'Dragging did not orbit the model');
    await click('.home');await page.mouse.move(10,10);await page.waitForTimeout(280);
    assert.ok(!(await canvas.screenshot()).equals(orbit),'Camera did not return home');
    await click('.step');await watch('.watch output','mm');
    await click('[data-version=raw]');
    await click('.step');await watch('.watch output','arm.py · L27');
    const original=await item('.compact').evaluate(e=>e.firstChild.textContent);
    assert.equal(Buffer.byteLength(original),12078);
    assert.match(original,/class Controller/);assert.match(original,/def axis_push\(/);
    assert.ok(await page.evaluate(()=>CSS.highlights?.get('piper-current')?.size===1));
    await click('.step');await watch('.watch output','arm.py · L29');
    await click('.step');await watch('.watch output','arm.py · L90');
    await snap('raw-'+lang);
    await click('[data-version=guide]');
    assert.match(await item('.guide-text').innerText(),lang==='en'?/aim/i:/瞄准/);
    await click('[data-version=trace]');
    await checkpoint('0.440 s',/Tap|轻敲/);
    await click('.exec-button');assert.match(await item('.exec-list').innerText(),/Controller\.__call__ › slide/);
    await click('.exec-button');await click('.fetch-angle');await snap('tap-'+lang);
    await finish(3,48,true);
    await snap('slide-arrival-'+lang);
    await inspect('slide');await click('.fetch-angle');await snap('overhead-'+lang);
    await click('.home');assert.match(await item('.fetch-angle').innerText(),/Close-up|近景/);
    await click('.reset');await ready();
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.fetch-arm .elapsed').textContent)>.03);
    await click('.toggle');await page.waitForTimeout(150);
    const time=await item('.elapsed').innerText();
    await page.waitForTimeout(160);
    assert.equal(await item('.elapsed').innerText(),time);
    assert.ok(parseFloat(time)>0&&parseFloat(time)<2);
    await click('.reset');await ready();
    await trial('revision','single');
    assert.match(await page.locator('#showcase .blurb').innerText(),/local ablation|本地消融/);
    await click('[data-version=raw]');
    assert.match(await item('.watch span').innerText(),/Edited|消融代码/);
    const localText=await item('.compact').evaluate(e=>e.firstChild.textContent);
    assert.equal(localText,original.replace('self.ver >= 5','False # local'));
    await click('[data-version=trace]');
    await checkpoint('0.440 s',/Strike|击打/);
    await snap('single-'+lang);
    await finish(0,-1,false);
    await trial('layout','139');await trial('revision','8');
    assert.match(await page.locator('#showcase .blurb').innerText(),/miss|未达标/);
    await finish(1,50,true);
    await trial('layout','15');
    await trial('revision','1');await finish(0,-1,false);
    await trial('layout','425');
    assert.equal(await item('.table-revision option[value=single]').count(),0);
    assert.match(await page.locator('#showcase .blurb').innerText(),/miss|未达标/);
    await finish(22,29,true);
    await trial('task','push');
    assert.equal(await item('.table-layout').inputValue(),'85');
    for(const width of [320,390,834,1366])await fit(width);
    await checkpoint('0.520 s',/Push|推动/);
    await click('.fetch-angle');await snap('push-'+lang);await finish(13,38,true);
    await inspect('push',true);
    await trial('revision','1');await finish(0,-1,false);
    await trial('revision','0');await finish(0,-1,false);await inspect('push');
    await trial('task','pick');
    assert.equal(await item('.table-layout').inputValue(),'11');
    for(const width of [320,390,834,1366])await fit(width);
    await checkpoint('0.320 s',/Grip|夹紧/);
    await click('.fetch-angle');await snap('grip-'+lang);
    await finish(34,17,true);await snap('carry-'+lang);
    await inspect('pick');
    await trial('revision','0');await finish(30,21,true);
    await trial('task','slide');
    assert.equal(await item('.table-layout').inputValue(),'15');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/83,200/);
    console.log(lang,'passed three tasks, seven versions, one local ablation, pause, step, nested Python calls and four widths');
  }
  assert.deepEqual(errors,[]);
  await page.close();
}finally{await browser.close()}
