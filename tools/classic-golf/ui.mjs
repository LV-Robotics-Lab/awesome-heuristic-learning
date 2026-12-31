// The tested page is a local gallery. Use a fresh profile. A final fault test
// changes one policy byte locally and checks refusal to execute it.
import {launch,site} from './context.mjs';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const out=process.argv[2];
if(out)await mkdir(out,{recursive:true});
const {browser,page:p,errors,ctx}=await launch();
p.setDefaultTimeout(17000);
const root=p.locator('.cg'),q=s=>p.locator('.cg '+s),click=s=>q(s).click();
const attr=name=>root.getAttribute('data-'+name);
const at=(op,n)=>p.waitForSelector('.cg[data-op="'+op+'"][data-step="'+n+'"][aria-busy="false"]');
const load=(task,seed)=>p.waitForSelector('.cg[aria-busy="false"][data-task="'+task+'"][data-seed="'+seed+'"][data-op="setup"]');
const shot=async name=>{if(out)await root.screenshot({path:join(out,name+'.png')})};
const texts=async s=>(await q(s).allTextContents()).join(' ');
const calls=async()=>{
  await click('.exec-button');
  const list=q('.exec-list');
  assert(await list.isVisible());
  return list.innerText();
};
const stage=async()=>q('canvas').evaluate(c=>c.toDataURL());
const probe=async i=>{
  await q('.cg-alts button').nth(i).click();
  await q('.cg-stop-test').waitFor({state:'visible'});
  assert((await texts('.cg-response')).includes('/'));
};
const finish=async (steps,ok,ret)=>{
  await click('.cg-end');
  await at('judge',steps);
  assert.equal(await attr('verdict'),String(ok));
  assert.equal(await q('.cg-return').getAttribute('title'),String(ret));
};
async function move(option,task,seed=300000){
  await q('.cg-task').selectOption('golf-'+option);
  await load(task,seed);
}
async function start(task,seed){
  await q('.cg-seed').selectOption(String(seed));
  await load(task,seed);
}
async function goto(path){
  await p.goto(new URL(path,site).href,{waitUntil:'domcontentloaded'});
}
async function coverage(){
  const errors=await root.evaluate(box=>[box,...box.querySelectorAll('.stage,.editor,.tools,.stage-head,.editor-head,.cg-mid,.measure,.cg-cells,.cg-test')]
    .map(n=>[n.className,n.scrollWidth-n.clientWidth]).filter(x=>x[1]>1));
  assert.deepEqual(errors,[]);
}
try {
  await goto('?env=acro&policy=golf&start=300130#classic');
  await load('acrobot',300130);
  assert.equal(await attr('runtime'),'3.14.2/2.4.6/1.4.0');
  assert.equal(await q('.cg-one').innerText(),'play=lambda o:o[4]/7%3');
  assert.equal(await q('.cg-sensors .cg-used').count(),1);
  assert.equal(await q('.cg-seed option').count(),550);
  assert.equal(await attr('verdict'),null);
  assert.equal(await texts('.cg-applied'),'—');
  const initial=await stage();
  await click('.cg-call');await at('read',0);
  assert.equal(await texts('.cg-raw'),'—');
  await click('.cg-call');await at('raw',0);
  assert.equal(await texts('.cg-applied'),'—');
  await click('.cg-call');await at('action',0);
  assert((await texts('.cg-applied')).includes('−')||(await texts('.cg-applied')).includes('-'));
  assert.equal(await stage(),initial);
  await click('.cg-call');await at('integrate',0);
  assert.notEqual(await stage(),initial);
  await click('.cg-step');await at('reward',1);
  const live=await stage(),sys=await calls();
  assert.equal((sys.match(/AcrobotEnv\._dsdt/g)||[]).length,4);
  assert(sys.includes('TimeLimit.step')&&sys.includes('episode')&&sys.includes('rk4'));
  await shot('calls');
  await q('.exec-list li button').filter({hasText:'_dsdt'}).nth(2).click();
  await at('slope',0);
  assert((await texts('.cg-reading output')).startsWith('k3'));
  await click('.cg-line');
  assert((await texts('.cg-here code')).includes('ddtheta2'));
  assert.equal(await q('.cg-source select').inputValue(),'gymnasium/envs/classic_control/acrobot.py');
  await click('[data-pane=explain]');
  assert((await texts('.cg-guide')).includes('101'));
  await click('[data-pane=trace]');
  await click('.cg-step');await at('reward',1);assert.equal(await stage(),live);
  await probe(2);assert.notEqual(await stage(),live);
  await shot('branch');
  await click('.cg-stop-test');assert.equal(await stage(),live);
  await finish(101,true,-100);
  await shot('101');
  await q('.cg-history input').evaluate(slider=>{slider.value=1;slider.dispatchEvent(new Event('input',{bubbles:true}))});
  await at('setup',0);assert.equal(await stage(),initial);
  await probe(1);await finish(101,true,-100);
  for(const [seed,n] of [[300145,102],[300013,135],[300465,118],[300487,120],[300315,271]]){
    await start('acrobot',seed);await finish(n,false,1-n);
  }
  console.log('Acrobot · reset, four RK stages, calls, original, probe, rewind, five misses and cutoff');
  await move('cart','cartpole',300315);
  await start('cartpole',300172);
  await click('.toggle');await p.waitForFunction(()=>Number(document.querySelector('.cg').dataset.step)>3);
  await click('.toggle');
  const n=await attr('step');
  await p.waitForTimeout(210);assert.equal(await attr('step'),n);
  await click('.cg-step');await at('reward',Number(n)+1);
  assert((await calls()).includes('play › sum'));
  await click('.exec-button');
  await probe(0);
  await q('.cg-jump input').fill('417');
  await click('.cg-jump button');
  await at('reward',417);
  assert((await texts('.cg-applied')).includes('←'));
  assert.equal(await attr('verdict'),null);
  await finish(500,true,500);
  await click('.reset');await load('cartpole',300172);
  await click('.cg-next');await load('cartpole',300173);
  await start('cartpole',300000);
  console.log('CartPole · pause, sum call, extra command, 300172, next and reset');
  for(const [key,task,count,ret] of [['mountain','mountaincar',105,-105],['continuous','mountaincar-cont',161,92.10000000000002],['pendulum','pendulum',200,-126.08246768784633]]){
    await move(key,task);await probe(2);await click('.cg-step');await at('reward',1);
    assert.equal(await q('.cg-stop-test').isVisible(),false);
    await shot(key);
    await finish(count,true,ret);
    assert.equal(await attr('task'),task);
  }
  await click('.enlarge');assert(await p.locator('.cg.expanded').isVisible());
  await p.keyboard.press('Escape');assert(!await p.locator('.cg.expanded').isVisible());
  await p.locator('.check-toggle').click();
  assert((await p.locator('#run-checks').innerText()).includes('519,521'));
  for(const width of [1440,905,828,820,600,420,390,375,360,335,320]){
    await p.setViewportSize({width,height:860});await coverage();
    if(width===375)await shot('mobile');
  }
  await p.setViewportSize({width:1280,height:850});
  console.log('Cars & Pendulum · complete episodes, probes, verification, resize');
  await p.locator('.cg-runtime').click();await load('pendulum',300000);
  assert.equal(await attr('runtime'),'3.12.1/1.26.4/1.4.0');
  assert.equal(new URL(p.url()).searchParams.get('golfPy'),'312');
  await finish(200,true,-126.08246767469558);
  await move('cart','cartpole');
  await start('cartpole',1000);
  await q('.cg-policy').selectOption('improved');
  await p.waitForSelector('.classic .cl-view[data-scene="cart"]');
  assert.equal(new URL(p.url()).searchParams.has('golfPy'),false);
  const classic=p.locator('.classic .cl-controls select');
  assert.equal(await classic.nth(2).inputValue(),'1000');
  await classic.nth(1).selectOption('golf');
  await load('cartpole',1000);
  await q('.cg-task').selectOption('mountain');
  await p.waitForSelector('.classic .cl-view[data-scene="mountain"]');
  await classic.nth(0).selectOption('golf-acro');
  await load('acrobot',300000);
  console.log('NumPy 1.26.4 · full result and Classic routing both ways');
  await p.setViewportSize({width:375,height:860});
  await goto('?env=acro&policy=golf&start=300145&lang=zh#classic');
  await load('acrobot',300145);
  await finish(102,false,-101);await coverage();
  assert((await texts('.cg-target')).includes('未达标'));
  await shot('cn');await click('[data-pane=source]');
  assert((await texts('.cg-code')).includes('play=lambda'));
  await click('[data-pane=explain]');
  assert((await texts('.cg-guide')).includes('第 101 步'));
  await p.setViewportSize({width:1280,height:850});
  await ctx.route('**/classic-golf/cartpole.py.txt',async r=>{
    const response=await r.fetch(),b=await response.body();b[2]^=1;
    await r.fulfill({response,body:b});
  });
  await goto('?env=cart&policy=golf&start=300172#classic');
  await q('.cg-wait button').waitFor({state:'visible'});
  assert((await texts('.cg-wait')).includes('digest mismatch'));
  assert(await q('.toggle').isDisabled());
  assert.equal(await attr('verdict'),null);
  assert.deepEqual(errors,[]);
  console.log('Chinese, mobile and altered policy rejected. Chrome',browser.version());
} catch(e){
  console.log('At',p.url(),(await root.innerText({timeout:900}).catch(()=>'' )).slice(0,480));
  if(out)await p.screenshot({path:join(out,'error.png')});
  throw e;
} finally {await browser.close()}
