// End-to-end UI, source mapping and reset checks. BASE should end in '/'.
import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';

const browser=await start();
const base=process.env.BASE||'http://127.0.0.1:4325/';
try {
  const page=await browser.newPage({viewport:{width:1370,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(55000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.url().includes('push-alphabet/')&&r.status()>=400)errors.push(r.url())});
  const root='.bench.push-alphabet';
  const panel=page.locator(root),el=s=>panel.locator(s);
  const ready=marker=>page.waitForSelector(root+'[data-pa-marker="'+marker+'"]:not(.playing)');
  const open=async params=>{
    await page.goto(base+'?'+params+'#push-alphabet');
    await ready(params.includes('paCue=end')?'score':params.includes('paCue=first')?'plan':'layout');
    assert.equal(await el('.table-source').inputValue(),'push-alphabet');
  };
  const measure=async width=>{
    await page.setViewportSize({width,height:960});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const stats=await panel.evaluate(b=>{
      const tests=['.stage-head','.pa-word','.pa-hud','.pa-row','.pa-options','.pa-sides','.tools','.measure','.editor-head'];
      const overflow=tests.filter(s=>{const e=b.querySelector(s);return e.scrollWidth>e.clientWidth+1});
      const c=b.querySelector('canvas'),gl=c.getContext('webgl2'),v=new Uint8Array(4),colors=new Set();
      for(let i=1;i<12;i++)for(let j=1;j<10;j++){
        gl.readPixels(i*c.width/12,j*c.height/10,1,1,gl.RGBA,gl.UNSIGNED_BYTE,v);
        colors.add(v.join());
      }
      return {overflow,colors:colors.size,w:c.clientWidth,h:c.clientHeight};
    });
    assert.deepEqual(stats.overflow,[],JSON.stringify({width,stats}));
    assert.ok(stats.colors>4&&stats.w>235&&stats.h>220,JSON.stringify({width,stats}));
  };
  await open('paWord=HI&paSeed=0&paCue=first');
  assert.equal(await el('.rv-row.on').getAttribute('data-number'),'586');
  await el('.exec-button').click();
  assert.match(await el('.exec-list').innerText(),/mj_step/);
  await el('.exec-button').click();
  await el('[data-version="raw"]').click();
  assert((await el('.rv-raw select').inputValue()).endsWith('mpc_letter.py'));
  assert.match(await el('.rv-srcrow.rv-hot').textContent(),/self.phase = "GOTO"/);
  await el('[data-version="guide"]').click();
  assert.match(await el('.rv-guide .rv-hot').innerText(),/GOTO/);
  await el('[data-version="trace"]').click();
  await el('.pa-top').click();
  assert.equal(await el('.pa-top').getAttribute('aria-pressed'),'true');
  await el('.pa-home').click();
  await el('.rv-end').click();await ready('score');
  assert.equal(await panel.getAttribute('data-pa-hits'),'2');
  assert.equal(await panel.getAttribute('data-pa-step'),'138');
  assert.equal(await panel.getAttribute('data-pa-steps'),'91322');
  for(const w of [320,375,390,520,820,821,970,1370])await measure(w);
  await el('.pa-plan').click();await ready('plan');
  await el('.pa-word input').fill('WWWWWWW');await el('.pa-word button').click();
  assert.equal(await el('.pa-error').isVisible(),true);
  await el('.pa-word input').fill('i');await el('.pa-word button').click();
  await el('.rv-end').click();await ready('score');
  assert.equal(await el('.pa-word input').inputValue(),'I');
  assert.equal(await panel.getAttribute('data-pa-hits'),'1');
  await el('.reset').click();await ready('layout');
  await el('.step').click();await ready('assign');
  await el('.pa-seed').selectOption('2');
  await el('.pa-budget').selectOption('1500');
  await el('.reset').click();await ready('layout');
  assert.match(page.url(),/paSeed=2/);
  assert.match(page.url(),/paBudget=1500/);
  await open('lang=zh&paWord=AUTOLAB&paSeed=7');
  assert.equal(await el('.pa-row div').count(),7);
  assert.equal(await el('.pa-word button').innerText(),'拼字');
  for(const w of [320,390,821,1370])await measure(w);
  assert.deepEqual(errors,[]);
  console.log('Browser checks pass in Chrome '+browser.version());
}finally{await browser.close()}
