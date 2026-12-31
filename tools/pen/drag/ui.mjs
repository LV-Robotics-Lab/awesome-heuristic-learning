import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dragNote, jointDrag} from '../../../docs/lab/pen/drag.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.SITE||'http://127.0.0.1:4292/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
const en=(e,z)=>e;
const values=readFileSync(new URL('pairs.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
for(const line of values){
  const [factor,native,chrome]=line.split(',');
  const scale=jointDrag(new URLSearchParams({jointDrag:factor}));
  const message=dragNote(scale,null,en);
  assert(message.includes('Native '+native+'/128')&&message.includes('Chrome '+chrome+'/128'));
  assert(!dragNote(scale,13,en).includes('/128'));
}
assert.equal(jointDrag(new URLSearchParams('grip=wide&jointDrag=0.6')),undefined);
assert.equal(jointDrag(new URLSearchParams('grip=drag&jointDrag=Infinity')),6);
try{
  const errors=[];
  const p=await browser.newPage({viewport:{width:1428,height:920}});
  p.setDefaultTimeout(75000);
  p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator('.bench '+s);
  const scale=q('.drag-factor select'),grip=q('.pen-grip select');
  const wait=async expr=>p.waitForFunction(expr);
  const ready=()=>wait(()=>document.querySelector('.bench .pool-finish')?.disabled===false&&document.querySelector('.listing')?.innerText.includes('joint_scale='));
  const finish=async(time,turns)=>{
    await ready();
    await q('.pool-finish').click();
    await p.waitForFunction(seconds=>document.querySelector('.measure')?.innerText.includes('Result')&&document.querySelector('.watch')?.innerText.includes(seconds),time);
    assert.match(await q('.watch').innerText(),/f₀/);
    assert((await q('.measure').innerText()).includes(turns));
  };
  await p.goto(base+'?jointDrag=0.2&seed=845230#pen',{waitUntil:'domcontentloaded'});
  await finish('16.390','8.24');
  await scale.selectOption('0.6');
  await finish('60.000','30.81');
  await q('.seed select').selectOption('845249');
  await finish('60.000','30.82');
  assert.match(await p.locator('.blurb').innerText(),/102\/128/);
  await q('.fixed').click();
  assert(!/128/.test(await p.locator('.blurb').innerText()));
  await q('.phase select').selectOption('18');
  await wait(()=>document.querySelector('.listing')?.innerText.includes('a = 18'));
  await q('.measured').click();
  await wait(()=>document.querySelector('.listing')?.innerText.includes('pen_state_at_release'));
  await grip.selectOption('adjusted');
  await wait(()=>!document.querySelector('.drag-factor')&&document.querySelector('.listing')?.innerText.includes('step_with_friction'));
  assert(!new URL(p.url()).searchParams.has('jointDrag'));
  assert(!/joint_scale/.test(await q('.listing').innerText()));
  await grip.selectOption('drag');
  await ready();
  assert.equal(await scale.inputValue(),'0.6');
  assert.equal(await q('.seed select').inputValue(),'845249');
  await p.goto(base+'?lang=zh&grip=drag&jointDrag=0.3#pen',{waitUntil:'domcontentloaded'});
  await ready();
  for(const width of [768,390,340,320]){
    await p.setViewportSize({width,height:882});
    await p.waitForTimeout(130);
    const clipped=await p.evaluate(()=>{
      const elements=['.pen-grip','.drag-factor','.elapsed','.start-method','.seed','.measure','.pool-finish']
        .map(s=>document.querySelector('.bench '+s).getBoundingClientRect());
      return elements.filter((r,i)=>!r.width||r.left<0||r.right>innerWidth+1||
        elements.slice(i+1).some(o=>Math.min(o.right,r.right)>Math.max(o.left,r.left)+1&&Math.min(o.bottom,r.bottom)>Math.max(o.top,r.top)+1));
    });
    assert.deepEqual(clipped,[],width+' px');
  }
  assert.deepEqual(errors,[]);
  console.log('Paired verdicts, two scales, manual offset, seed, grip changes, four widths and Chinese controls checked.');
}finally{await browser.close()}
