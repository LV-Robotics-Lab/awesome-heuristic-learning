import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
const browser=await start(),p=await browser.newPage({viewport:{width:1390,height:975}});
const base=process.env.BASE||'http://127.0.0.1:4322/';
const errors=[];
p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const L=s=>p.locator('.sg-bench '+s);
const snap=async name=>{if(process.env.SNAP)await p.locator('.sg-bench').screenshot({path:process.env.SNAP+name+'.png'})};
async function change(s,v){
  await L('.sg-'+s).selectOption(v);
  await p.waitForFunction(([s,v])=>document.querySelector('.sg-'+s)?.value===v&&document.querySelector('.sg-bench .step')?.disabled===false,[s,v],{timeout:90000});
  await p.waitForTimeout(400);
  console.log('Changed',s,v,p.url());
}
async function finish(){
  await L('.pool-finish').click();
  await p.waitForFunction(()=>document.querySelector('.sg-bench .sw-hud strong')?.textContent==='At 20 cm',null,{timeout:90000});
  console.log('Finished',await L('.stage').innerText());
}
try{
  await p.goto(new URL('?sgSlot=D08&sgPose=1#sharpa-general',base).href,{waitUntil:'domcontentloaded'});
  await L('.sg-slot').waitFor({timeout:90000});
  await L('.toggle').click();
  await L('.reset').click();
  assert.equal(await L('.sg-slot option').count(),10);
  assert.equal(await L('.sg-pose option').count(),25);
  const text=()=>L('.editor').innerText();
  await p.waitForTimeout(180);
  const entry=await text();
  await snap('entry');
  await L('.step').click();
  await p.waitForTimeout(360);
  assert.notEqual(entry,await text());
  await L('[data-version="guide"]').click();
  await L('[data-version="trace"]').click();
  await finish();
  await snap('end');
  await change('slot','D05');
  await change('pose','25');
  await p.setViewportSize({width:375,height:820});
  await p.waitForTimeout(1500);
  await snap('phone');
  await finish();
  await snap('phoneDone');
  await p.goto(new URL('?lang=zh&sgSlot=D09&sgPose=5#sharpa-general',base).href,{waitUntil:'domcontentloaded'});
  await L('.sg-slot').waitFor({timeout:90000});
  assert.equal(await L('.sg-slot').inputValue(),'D09');
  assert.equal(await L('.sg-pose').inputValue(),'5');
  await L('.sw-views button').last().click();
  await L('.toggle').click();
  await L('[data-version="guide"]').click();
  await snap('chinese');
  await L('[data-version="trace"]').click();
  await L('.pool-finish').click();
  await p.waitForFunction(()=>document.querySelector('.sg-bench .sw-hud strong')?.textContent==='已抬升 20 厘米',null,{timeout:90000});
  await snap('chineseEnd');
  assert.deepEqual(errors,[]);
  console.log('OK');
}catch(e){console.log((await p.locator('.bench').first().innerText({timeout:1000}).catch(()=>''))?.slice(0,800),errors);throw e}
finally{await browser.close()}
