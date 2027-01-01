import {browserRun} from './serve.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

const capture=process.argv[2];
if(capture)mkdirSync(capture,{recursive:true});

await browserRun(async (page,base,chrome)=>{
  const errors=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const wait=()=>page.locator('.mass-compare:enabled').waitFor();
  const shot=async(name,selector='.bench')=>{
    if(capture)await page.locator(selector).screenshot({path:join(capture,name+'.png')});
  };
  async function jump(where){
    await page.locator('[data-jump="'+where+'"]').click();
    await wait();
  }
  const stats=()=>page.locator('.mass-stats output').allTextContents();
  const url=()=>new URL(page.url()).searchParams;
  const open=async(zh=false)=>{
    await page.goto(base+'/?control=walker&policy=mass&seed=6136582372'+(zh?'&lang=zh':'')+'#envpool');
    await wait();
  };
  async function fit(width){
    await page.setViewportSize({width,height:990});
    const issues=await page.locator('.stage').evaluate(stage=>{
      const controls=stage.querySelectorAll('.stage-head label,.elapsed,.mass-hud,.mass-command,.mass-actions button,.mass-choice button,.home,.pool-finish');
      const inside=stage.getBoundingClientRect();
      const boxes=Array.from(controls).map(e=>[e.className||e.innerText,e.getBoundingClientRect()]).filter(([,v])=>v.width>0&&v.height>0);
      const errors=[];
      for(const [i,[name,v]] of boxes.entries()){
        if(v.left<inside.left||v.right>inside.right)errors.push(name+' out of bounds');
        for(const [other,w] of boxes.slice(0,i)){
          if(Math.min(v.right,w.right)>Math.max(v.left,w.left)+1&&Math.min(v.bottom,w.bottom)>Math.max(v.top,w.top)+1)
            errors.push(name+' overlaps '+other);
        }
      }
      return errors;
    });
    if(issues.length)errors.push(width+' '+issues.join(' | '));
  }
  await open();
  assert.equal(await page.locator('.mass-case option').count(),96);
  await jump('before');
  assert.equal((await stats())[0],'1.0000×');
  await page.locator('.step').click();
  await page.waitForFunction(()=>document.querySelector('[data-mass="0"]').textContent==='1.1698×');
  assert.equal((await stats())[1],'1.0000×');
  await shot('switch');
  await jump('after');
  assert.deepEqual(await stats(),['1.1698×','1.1603×','1.1297×']);
  assert.equal(await page.locator('.mass-command i').count(),6);
  const partial=await page.locator('.measure').innerText();
  await shot('after');
  await page.locator('.mass-compare').click();
  const rows=page.locator('.mass-results table:first-child tbody tr td:last-child');
  assert.deepEqual(await rows.allTextContents(),['—','—','—','—']);
  await page.locator('.mass-run button').click();
  await page.waitForFunction(()=>document.querySelector('.mass-run span').textContent.includes('complete'));
  const scores=await rows.allTextContents();
  assert.equal(scores.length,4);
  assert.ok(scores.every(s=>/^\d+ \/ [-\d.]+$/.test(s)));
  await shot('compared');
  await page.locator('.mass-close').click();
  assert.equal(await page.locator('.measure').innerText(),partial);
  await page.locator('.pool-finish').click();
  await page.locator('.pool-finish').waitFor({state:'hidden'});
  const result=await page.locator('.measure b').allTextContents();
  assert.equal(result[0].split(' ')[0],scores[0].split(' ')[0]);
  assert.ok(Math.abs(Number(result[1])-Number(scores[0].split(' / ')[1]))<.01);
  await page.locator('[data-version=raw]').click();
  const src=page.locator('.mass-files select');
  assert.equal(await src.locator('option').count(),10);
  await src.selectOption('inertia/posterior.py');
  assert.ok((await page.locator('.compact').innerText()).includes('class Mass'));
  await page.locator('[data-version=guide]').click();
  assert.ok((await page.locator('.guide-text').innerText()).includes('weight'));
  await page.locator('[data-version=raw]').click();
  assert.equal(await src.inputValue(),'inertia/posterior.py');
  await page.locator('[data-version=trace]').click();
  await jump('before');
  await page.locator('[data-example="6153666771"]').click();
  await jump('later');
  assert.equal(url().get('seed'),'6153666771');
  assert.deepEqual((await stats()).slice(0,2),['0.9197×','0.9189×']);
  await shot('lighter');
  for(const width of [1460,1150,1040,935,861,824,820,750,610,520,489,444,414,390,375,360,340,320]){
    await fit(width);
    if([320,390,489,861,1150].includes(width))await shot('en-'+width,'.stage');
  }
  for(const method of ['mass-raw','mass-threshold','mass-fixed','mass']){
    await page.locator('.walker-method select').selectOption(method);
    await wait();
    assert.equal(url().get('policy'),method);
    assert.equal(url().get('seed'),'6153666771');
    await jump('later');
    assert.equal((await stats())[0],'0.9197×');
    if(method==='mass-raw'||method==='mass-threshold')assert.equal((await stats())[1],'—');
    if(method==='mass-fixed')assert.equal((await stats())[2],'1.0000×');
  }
  await page.locator('.walker-method select').selectOption('base');
  await page.locator('.pool-finish:enabled').waitFor();
  assert.equal(url().get('policy'),null);
  assert.equal(url().get('seed'),null);
  assert.equal(await page.locator('.mass-hud').count(),0);
  await page.locator('.walker-method select').selectOption('mass');
  await wait();
  assert.equal(url().get('seed'),'6136582372');
  await open(true);await jump('after');
  assert.ok((await page.locator('.mass-hud').innerText()).includes('质量'));
  for(const width of [320,360,390,420,485,510,821,980,1300]){
    await fit(width);
    if([320,390,1300].includes(width))await shot('zh-'+width,'.stage');
  }
  console.log(JSON.stringify({chrome,scores,errors}));
  assert.deepEqual(errors,[]);
});
