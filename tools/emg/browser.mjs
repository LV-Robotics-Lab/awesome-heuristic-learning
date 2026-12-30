// HP_BROWSER=chrome node tools/emg/browser.mjs http://127.0.0.1:4198/ [wrist.emg] [sample_left.hdf5]
// Only the synthetic diagnostics run against the deployed page. Recordings stay on localhost.
// Copyright (c) 2026 Alex.Zhang for the reference and original test protocol.
// SPDX-License-Identifier: LicenseRef-MITNC-1.0 — see LICENSE.txt.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {js,py,packed,notice} from '../../docs/lab/emg/original.js';

const base=new URL(process.argv[2]||'http://127.0.0.1:4198/');
const local=['127.0.0.1','localhost','[::1]'].includes(base.hostname);
if(!local){
  assert.equal(base.href,'https://lv-robotics-lab.github.io/awesome-heuristic-learning/');
  assert.equal(process.argv.length,3,'Never test local recordings with a remote origin');
}
const file=process.argv[3]&&resolve(process.argv[3]);
const left=process.argv[4]&&resolve(process.argv[4]);
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});

async function original(page,mode){
  // Compare in the same realm. The last bit of Math.asinh is platform-specific.
  const {p,blocks}=await page.evaluate(async key=>{
    const {P}=await import('./lab/emg/original.js');
    const {diagnostic}=await import('./lab/emg/samples.js');
    const {X,p}=diagnostic(key);
    return {p,blocks:P(X,p).filter((_,i)=>i%40===0)};
  },mode);
  return {p,y:Array.from({length:10000},(_,i)=>blocks[Math.floor(i/40)])};
}
const errors=[];

async function check(width,zh,detailed=false){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.method()!=='GET'){errors.push(req.method());return route.abort()}
    return u.origin===base.origin?route.continue():route.abort();
  });
  await page.goto(new URL((zh?'?lang=zh':'')+'#emg',base).href);
  const q=s=>page.locator(s);
  const click=async s=>q(s).click({timeout:9000});
  const ctl=q('.emg');
  await q('.emg[data-line="-1"]').waitFor();
  await page.waitForFunction(()=>document.getElementById('emg-style')?.sheet);
  const pulse=await original(page,'pulse');
  const shape=async()=>{
    const clipped=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.emg,.emg button,.emg input,.emg select,.em-inspect,.em-controls,.measure,.em-seek,.em-bottom,.em-matrix,.em-title,.emg-dialog[open],.emg-dialog[open] button,.emg-dialog[open] pre')];
      const bad=nodes.filter(x=>x.offsetHeight&&(
        x.scrollWidth>x.clientWidth+2 || x.getBoundingClientRect().right>innerWidth+1 ||
        x.closest('.emg')&&x.scrollHeight>x.clientHeight+2));
      const list=bad.map(x=>[x.className,x.textContent.slice(0,32),x.clientWidth,x.scrollWidth,x.clientHeight,x.scrollHeight]);
      if(document.documentElement.scrollWidth>innerWidth+1)list.push('page');
      return list;
    });
    assert.deepEqual(clipped,[],width+' '+(zh?'zh':'en')+' '+JSON.stringify(clipped));
  };
  const frame=()=>page.evaluate(()=>{
    const q=s=>document.querySelector(s);
    const n=q('.emg'),chart=q('.em-hand'),bar=q('.exec-bar');
    return {block:+n.dataset.block,line:+n.dataset.line,rows:+n.dataset.rows,pose:chart.dataset.pose.split(',').map(Number),
      joint:+chart.dataset.joint,truth:chart.dataset.reference,cycle:+bar.dataset.cycle,
      active:[...document.querySelectorAll('.listing .statement')].findIndex(b=>b.parentElement.classList.contains('on')),
      focus:Number(q('.em-joint').value),lit:document.querySelectorAll('.em-coeff .is-active').length,
      watch:q('.watch output').textContent,channel:q('.em-h canvas').dataset.channel,
      current:q('.exec-path').textContent,time:q('.elapsed').textContent};
  });
  async function assertPose(expected,line,block,rows){
    const a=await frame();
    assert.equal(a.line,line);assert.equal(a.active,line);assert.equal(a.block,block);
    assert.equal(a.rows,rows);assert.equal(a.cycle,block+1);
    assert.deepEqual(a.pose,expected);
    assert.equal(a.focus,a.joint);
    return a;
  }
  const advance=async n=>page.evaluate(times=>{
    for(let i=0;i<times;i++)document.querySelector('.step').click();
  },n);
  const seek=async t=>q('.em-seek input').evaluate((s,t)=>{
    s.value=t;s.dispatchEvent(new Event('input',{bubbles:true}));
  },t);
  const use=async mode=>{
    await q('.em-source').selectOption(mode);
    await click('.em-end');
  };
  async function compare(){
    await click('.em-compare');
    await page.waitForFunction(()=>document.querySelectorAll('.ed-results dd').length===7||
      /incomplete|未完成/.test(document.querySelector('.ed-msg')?.textContent),null,{timeout:90000});
    await shape();
    const values=await q('.ed-results dd').allTextContents();
    assert.equal(values.length,7);
    assert.equal(values[0],zh?'完全一致':'Identical');
    assert.deepEqual(values.slice(1,5),['0','0','4040','0']);
    assert(+values[5]<1e-12 && +values[6]<1e-5,values);
    await click('.ed-title button');
    return values;
  }
  await shape();
  assert.match(await q('.em-legend').innerText(),zh?/合成自检/:/Synthetic test/);
  await assertPose(pulse.p,-1,-1,0);
  await click('.em-switch');await shape();
  await advance(3);
  const read=await assertPose(pulse.p,2,0,0);
  assert.equal(read.channel,'-1'); // Envelope tab is hidden. Raw tab follows this channel.
  assert.match(read.watch,/30…69/);assert.match(read.current,/P › Math.abs ×40/);
  assert.equal(await q('.em-raw').getAttribute('data-channel'),'15');
  await click('.em-switch');await shape();
  await click('.em-baseline');
  const anchor=await assertPose(pulse.p,6,43,0);
  assert.equal(anchor.time,'0.000 s');
  await advance(5);
  const call=await assertPose(pulse.p,11,43,0);
  assert.equal(call.lit,1);
  assert.equal(call.joint,0);
  assert.match(call.current,/P › joint › g.*P › joint › Math.exp/);
  await advance(1);
  const parts=await assertPose(pulse.p,12,43,0);
  assert.equal(parts.lit,4);
  assert.match(parts.current,/P › joint › g ×3/);
  await click('.em-edit');await shape();
  const applied=await assertPose(pulse.y[3999],14,142,4000);
  assert.equal(applied.time,'2.00 s');
  assert.match(applied.current,/O.push ×40/);
  await click('.em-history');await shape();
  assert.equal(await q('.em-raw').getAttribute('data-samples'),'100');
  await click('.em-history');
  await click('.em-switch');await seek(144);
  assert.equal(await q('.em-raw').getAttribute('data-block'),'144');
  await click('.em-switch');await click('.em-weights');
  await shape();
  const table=await q('.em-matrix button').evaluateAll(nodes=>nodes.map(b=>[...b.querySelectorAll('span')].map(el=>+el.textContent)));
  assert.equal(table.length,20);
  for(let j=0;j<20;j++)assert.deepEqual(table[j],[0,20,40,60].map(i=>packed.charCodeAt(i+j)-80));
  await q('.em-matrix button').nth(19).click();
  const pending=await assertPose(pulse.y[4039],13,144,4040);
  assert.equal(pending.joint,19);assert.equal(pending.lit,4);
  assert.equal(pending.watch,'s[19] = '+pulse.y[4040][19].toFixed(5)+' rad');
  await advance(1);
  await assertPose(pulse.y[4040],14,144,4080);
  await click('.em-weights');
  await click('.em-end');await shape();
  const end=await assertPose(pulse.y[9999],15,292,10000);
  assert.equal(end.time,'5.00 s');
  await click('.exec-button');
  const calls=await q('.exec-list li code').allTextContents();
  assert.equal(calls.filter(x=>x.endsWith('Math.abs ×40')).length,16);
  assert.equal(calls.filter(x=>x.endsWith('g ×3')).length,20);
  assert.equal(calls.filter(x=>x.endsWith('Math.exp')).length,20);
  assert.equal(calls.filter(x=>x.endsWith('O.push ×40')).length,1);
  assert.equal(calls.length,151);
  await click('.exec-button');
  await click('[data-version=raw]');
  const source=await q('.compact').textContent();
  assert(source.includes(js)&&source.includes(py)&&source.includes(notice));
  await click('[data-version=guide]');
  assert.equal(await q('.listing .comment').count(),16);
  await click('[data-version=trace]');
  await click('.em-open');await shape();
  await q('.ed-clip').selectOption({index:1});
  assert.match(await q('.emg-dialog pre').textContent(),/72026624-90425959/);
  await q('.ed-clip').selectOption({index:0});
  assert.match(await q('.emg-dialog pre').textContent(),/0-1795207/);
  await q('.emg-dialog input').setInputFiles({name:'corrupt.emg',mimeType:'application/octet-stream',buffer:Buffer.alloc(1795208)});
  await page.waitForFunction(()=>document.querySelector('.ed-msg')?.textContent.includes('SHA-256'));
  assert(await q('.ed-choice').isHidden());
  await click('.ed-title button');
  await click('.check-toggle');
  assert.match(await q('#run-checks').innerText(),/56,600,000/);
  await click('.check-toggle');
  if(detailed){
    for(const m of ['future','zero','swap','pulse']){
      await use(m);
      const data=await original(page,m);
      await assertPose(data.y.at(-1),15,292,10000);
      await seek(143);
      await assertPose(data.y[4039],14,143,4040);
      if(m==='future'){
        assert.deepEqual(data.y[4039],pulse.y[4039]);
        assert.notDeepEqual(data.y[4040],pulse.y[4040]);
      }
    }
    await click('.reset');
    await assertPose(pulse.p,-1,-1,0);
    await click('.toggle');
    await page.waitForFunction(()=>+document.querySelector('.emg').dataset.rows>=400);
    await click('.toggle');
    const a=await frame();
    assert(a.rows>0&&a.rows<10000);
    await assertPose(pulse.y[a.rows-1],14,a.block,a.rows);
    await page.waitForTimeout(220);
    assert.deepEqual(await frame(),a);
    await advance(1);
    await assertPose(pulse.y[a.rows-1],0,a.block+1,a.rows);
    await click('.em-end');
    const verified=await compare();
    console.log('Pyodide pulse',verified);
  }
  if(file&&(width===320||detailed)){
    await click('.em-open');
    await q('.emg-dialog input').setInputFiles(file);
    await q('.ed-run').waitFor();
    await shape();
    await click('.ed-run');
    await click('.em-end');
    const measured=await q('.measure b').allTextContents();
    assert.deepEqual(measured,['16.96°','16.71°','7166']);
    assert.equal((await frame()).truth,'visible');
    await click('.em-history');await shape();
    assert.equal(await q('.em-raw').getAttribute('data-samples'),'250');
    assert.match(await q('.em-now').textContent(),zh?/实测/:/Measured/);
    await click('.em-history');await shape();
    if(detailed){
      console.log('Pyodide first window',await compare());
      await seek(105);await click('.em-switch');
      assert.match(await q('.em-raw').getAttribute('title'),/^X\[m\]\[0\]/);
      await click('.em-switch');
      await click('.reset');
      assert.deepEqual(await q('.measure b').allTextContents(),['—','—','0']);
    }
  }
  if(left&&(width===320||detailed)){
    await click('.em-open');
    await q('.emg-dialog input').setInputFiles(left);
    await q('.ed-session option').first().waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelector('.ed-choice small')?.textContent.endsWith('_left.hdf5'));
    assert.equal(await q('.ed-offset option').count(),10);
    await shape();
    await click('.ed-run');await click('.em-end');
    assert.deepEqual(await q('.measure b').allTextContents(),['13.86°','11.29°','10000']);
    assert.match(await q('.em-legend').textContent(),zh?/左手/:/Left/);
    await click('.em-open');await q('.ed-offset').selectOption('11790');
    await click('.ed-run');await click('.em-end');
    assert.equal((await q('.measure b').allTextContents())[2],'8400');
    await shape();
  }
  await page.evaluate(()=>{location.hash='langid'});
  await ctl.waitFor({state:'detached'});
  assert.equal(await q('.emg-dialog').count(),0);
  await page.close();
  console.log(width,zh?'zh':'en','passed');
}
try{
  for(const width of [1440,834,390,320]){
    for(const zh of [false,true])await check(width,zh,width===1440&&!zh);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
