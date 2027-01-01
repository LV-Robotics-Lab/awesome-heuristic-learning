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
  const wait=()=>page.locator('.card-switch:enabled').waitFor();
  const shot=async(name,selector='.bench')=>{
    if(capture)await page.locator(selector).screenshot({path:join(capture,name+'.png')});
  };
  async function jump(where){
    await page.locator('[data-point="'+where+'"]').click();
    await wait();
  }
  const stats=()=>page.locator('.card-hud output').allTextContents();
  const url=()=>new URL(page.url()).searchParams;
  const open=async(zh=false)=>{
    await page.goto(base+'/?control=humanoid&policy=card-balance&condition=side&seed=74'+(zh?'&lang=zh':'')+'#envpool');
    await wait();
  };
  async function fit(width){
    await page.setViewportSize({width,height:990});
    const issues=await page.locator('.stage').evaluate(stage=>{
      const controls=stage.querySelectorAll('.stage-head label,.elapsed,.card-hud,.card-buttons button,.home,.pool-finish');
      const inside=stage.getBoundingClientRect();
      const boxes=Array.from(controls).map(e=>[e.className||e.innerText,e.getBoundingClientRect()]).filter(([,v])=>v.width>0&&v.height>0);
      const errors=[];
      for(const [i,[name,v]] of boxes.entries()){
        if(v.left<inside.left||v.right>inside.right||v.top<inside.top||v.bottom>inside.bottom)errors.push(name+' out of bounds');
        for(const [other,w] of boxes.slice(0,i)){
          if(Math.min(v.right,w.right)>Math.max(v.left,w.left)+1&&Math.min(v.bottom,w.bottom)>Math.max(v.top,w.top)+1)
            errors.push(name+' overlaps '+other);
        }
      }
      return errors;
    });
    if(issues.length)errors.push(width+' '+issues.join(' | '));
  }
  const view=async()=>{
    const value=await page.locator('.measure').innerText();
    return value.replace(/\n/g,' ');
  };
  const versions=['balance','handstand','score'];
  async function version(name){
    await page.locator('.card-method select').selectOption('card-'+name);
    await wait();
    assert.equal(url().get('policy'),'card-'+name);
  }
  async function gains(name){
    await page.locator('.card-show').click();
    await page.locator('.card-details:visible').waitFor();
    await page.locator('.card-form select').selectOption('16');
    assert.equal(await page.locator('.card-grid tbody tr').count(),{score:17,balance:18,handstand:41}[name]);
    await page.locator('.card-details summary').click();
    assert.ok((await page.locator('.card-details pre').textContent()).length>=200);
    await shot('gains-'+name,'.stage');
    await page.keyboard.press('Escape');
    await page.locator('.card-details:visible').waitFor({state:'hidden'});
  }
  await open();
  for(const name of versions){
    if(name!=='balance')await version(name);
    assert.equal(url().get('seed'),'74');
    assert.equal(url().get('condition'),'side');
    await jump('before');
    console.log(name,await view(),await stats());
    assert.match(await view(),/300\s*\/\s*1000/);
    assert.equal(await page.locator('.card-hud i').count(),17);
    await shot('before-'+name);
    await page.locator('.step').click();
    await jump('after');
    assert.match(await view(),/306\s*\/\s*1000/);
    assert.equal(await page.locator('.card-active').count(),1);
    await shot('after-'+name);
    await gains(name);
    await page.locator('[data-version=raw]').click();
    assert.equal(new TextEncoder().encode(await page.locator('.compact').evaluate(e=>e.firstChild.textContent)).length,
      {balance:991,handstand:998,score:992}[name]);
    await page.locator('[data-version=guide]').click();
    assert.ok((await page.locator('.guide-text').innerText()).length>30);
    await page.locator('[data-version=trace]').click();
    await page.locator('.pool-finish').click();
    await wait();
    await page.locator('.pool-finish').waitFor({state:'hidden'});
    console.log(name,await view(),await stats());
    await shot('end-'+name);
  }
  await version('handstand');
  await page.locator('.card-seed select').selectOption('0');
  await jump('before');
  await page.locator('.card-switch').click();
  await wait();
  assert.equal(url().get('condition'),null);
  assert.equal(url().get('seed'),'0');
  await page.locator('.card-switch').click();
  await wait();
  await jump('after');
  console.log('seed 0',await view(),await stats());
  assert.equal(url().get('condition'),'side');
  assert.equal(url().get('seed'),'0');
  for(const zh of [false,true]){
    if(zh){await open(true);await version('handstand');await jump('after')}
    for(const width of [1460,1150,1040,935,861,824,820,750,610,520,489,444,414,390,375,360,340,320]){
      await fit(width);
      if([320,390,489,861,1150].includes(width))await shot((zh?'zh':'en')+'-'+width,'.stage');
    }
  }
  await page.locator('.card-show').click();
  await shot('narrow-gains','.stage');
  await page.keyboard.press('Escape');
  await page.locator('.card-method select').selectOption('envpool');
  assert.equal(url().get('condition'),null);
  assert.equal(url().get('seed'),null);
  assert.equal(await page.locator('.card-hud').count(),0);
  console.log({chrome,errors});
  assert.deepEqual(errors,[]);
});
