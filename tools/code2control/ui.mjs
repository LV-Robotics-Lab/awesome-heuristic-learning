import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
const browser=await start(),p=await browser.newPage({viewport:{width:1390,height:975}});
const base=process.env.BASE||'http://127.0.0.1:4322/';
const errors=[];
p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const L=s=>p.locator('.c2-bench '+s);
async function change(s,v){
  await L('.c2-'+s).selectOption(v);
  await p.waitForFunction(([s,v])=>document.querySelector('.c2-'+s)?.value===v&&document.querySelector('.c2-bench .step')?.disabled===false,[s,v]);
  await p.waitForTimeout(400);
  console.log('Changed',s,v,p.url());
}
try{
  await p.goto(new URL('?c2Skill=balls_34#code2control',base).href,{waitUntil:'domcontentloaded'});
  await L('.c2-skill').waitFor();
  await L('.toggle').click();
  await L('.reset').click();
  const text=()=>L('.editor').innerText();
  await p.waitForTimeout(180);
  const entry=await text();
  await L('.step').click();
  await p.waitForTimeout(310);
  assert.notEqual(entry,await text());
  await L('.c2-inspect').click();
  assert.equal(await L('.c2-drawer tbody tr').count(),22);
  await L('.c2-inspect').click();
  await L('[data-version="guide"]').click();
  await L('[data-version="trace"]').click();
  await L('.pool-finish').click();
  await L('.c2-status').waitFor({timeout:100000});
  console.log('finish 1',await L('.stage').innerText());
  assert.equal(await L('.c2-status').textContent(),'Pass');
  await change('policy','open_loop');
  await L('.pool-finish').click();
  await L('.c2-status').waitFor();
  assert.equal(await L('.c2-status').textContent(),'Dropped');
  console.log('finish 2',await L('.stage').innerText());
  await change('skill','pen');
  await change('seed','2');
  await change('world','mismatch_late');
  await change('policy','closed_loop');
  await p.waitForTimeout(2200);
  assert.match(await L('.c2-status').textContent(),/noise/);
  await L('.toggle').click();
  assert.deepEqual(errors,[]);
  console.log('OK',await L('.stage').innerText());
} catch(e){console.log(await p.locator('.bench').first().innerText().catch(()=>null),errors);throw e}
finally{await browser.close()}
