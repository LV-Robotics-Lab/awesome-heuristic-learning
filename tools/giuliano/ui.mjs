// Test the integrated gallery in one local Chrome process. No external pages,
// remote media or native trial artifacts participate in these checks.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,snapshots]=process.argv.slice(2);
const origin=new URL(base);
assert(['localhost','127.0.0.1'].includes(origin.hostname),'Use a local docs server');
if(snapshots)await fs.mkdir(snapshots,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1',
    '--disable-background-networking']});
const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
page.setDefaultTimeout(20000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith(origin.origin+'/')?r.continue():r.abort());
const loc=s=>page.locator('.giuliano.bench '+s);
const status=loc('.rgb-status'),sensor=loc('.piper-camera');
const until=async(step,line)=>page.waitForFunction(([k,l])=>{
  const d=document.querySelector('.giuliano .rgb-status')?.dataset;
  return d&&d.step===String(k)&&d.source===String(l);
},[step,line]);
const raw=async()=>{
  const text=await loc('.compact').evaluate(e=>e.firstChild.textContent);
  assert(text.startsWith('# policy.py\n')&&text.includes('\n# trial.py\n'));
  const program=text.slice(12,text.indexOf('\n# trial.py\n'));
  assert.equal(Buffer.byteLength(program),4057);
  const current=await page.evaluate(()=>{
    const h=CSS.highlights.get('piper-current');
    return h?.size?Array.from(h)[0].toString().trim():'';
  });
  assert(current,'Missing Python highlight');
  return current;
};
async function checkScreen(label,width){
  if(width)await page.setViewportSize({width,height:900});
  const panel=page.locator('.giuliano.bench');
  await panel.scrollIntoViewIfNeeded();
  // Wait for the resize observer and the renderer to see the same rectangle.
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const faults=await panel.evaluate(panel=>{
    const selectors=['.stage-head select','.stage-head .elapsed','.rgb-status','.piper-camera',
      '.home','.pool-finish','.giuliano-jump','.measure>span','.tools button','.version button'];
    const visible=Array.from(panel.querySelectorAll(selectors.join(','))).filter(el=>
      !el.hidden&&el.getBoundingClientRect().width&&getComputedStyle(el).visibility==='visible');
    const bounds=panel.getBoundingClientRect(),bad=[];
    for(const [i,el] of visible.entries()){
      const b=el.getBoundingClientRect();
      if(b.left<bounds.left-1||b.right>bounds.right+1)bad.push('overflow '+el.className);
      for(const other of visible.slice(i+1)){
        const c=other.getBoundingClientRect();
        if(Math.min(c.right,b.right)-Math.max(c.left,b.left)>1&&
           Math.min(c.bottom,b.bottom)-Math.max(c.top,b.top)>1)
          bad.push('overlap '+el.className+' '+other.className);
      }
    }
    return bad;
  });
  assert.deepEqual(faults,[],label);
  if(snapshots)await panel.screenshot({path:path.join(snapshots,label+'.png'),animations:'disabled'});
}
async function goto(task,zh=false){
  const url=new URL(origin.href);
  url.search=new URLSearchParams({task,shift:1,layout:0,...(zh?{lang:'zh'}:{})});
  url.hash='giuliano';
  await page.goto(url.href);
  await status.waitFor();
  await until(0,'');
  assert.equal(await loc('.table-task').inputValue(),task);
  assert.equal(await loc('.table-source').inputValue(),'giuliano');
  assert.equal(await loc('.table-layout option').count(),500);
  assert.equal(await sensor.isVisible(),false);
}
async function complete(expected){
  await loc('.pool-finish').click();
  await until(expected,-230);
  assert.match(await status.innerText(),/^(Pass|通过)/);
  assert.equal(await loc('.step').isDisabled(),true);
}
try{
  await goto('recovery');
  await checkScreen('reset');
  await loc('.giuliano-jump').click();
  await until(493,49);
  await checkScreen('recover');
  assert.equal(await sensor.isVisible(),true);
  assert.equal(await sensor.locator('canvas').evaluate(e=>e.width+'x'+e.height),'1320x960');
  await checkScreen('phone',320);
  await sensor.click();await checkScreen('sensor');
  await sensor.click();await loc('[data-version=raw]').click();
  assert.equal(await loc('.watch output').innerText(),'policy.py · L49');
  assert.match(await raw(),/^return z\.mean/);
  for(const [tick,line,pattern] of [[493,28,/^return move/],[493,25,/^yield cmd/],
    [494,-213,/^tick\('CONTROL'\)/]]){
    await loc('.step').click();await until(tick,line);
    assert.match(await raw(),pattern);
    assert.equal(await loc('.watch output').innerText(),(line<0?'trial.py':'policy.py')+' · L'+Math.abs(line));
  }
  await checkScreen('step');
  await loc('.reset').click();await until(0,'');
  assert.equal(await sensor.isVisible(),false);
  await loc('[data-version=trace]').click();
  await complete(2696);
  await checkScreen('done');
  console.log('recovery · reset, checkpoint, paused stepping, source, sensor and final result');
  for(const [task,end] of [['letters',1808],['markers',632],['pod',560],['cube',880]]){
    await goto(task,true);
    await loc('.giuliano-jump').click();
    await page.waitForFunction(()=>Number(document.querySelector('.giuliano .rgb-status')?.dataset.step)>=40);
    assert.doesNotMatch(await status.innerText(),/通过/);
    await checkScreen(task+'-phone',320);
    await checkScreen(task+'-wide',1280);
    await complete(end);
    console.log(task,'· Chinese, narrow, desktop, checkpoint and completion');
  }
  for(const [key,value] of [['shift','0'],['layout','499'],['task','pod']]){
    await loc('.table-'+key).selectOption(value);
    await page.waitForFunction(([k,v])=>{
      const e=document.querySelector('.giuliano .rgb-status');
      return new URL(location.href).searchParams.get(k)===v&&e&&e.dataset.step==='0'&&
        !document.querySelector('.giuliano .pool-finish').disabled;
    },[key,value]);
    assert.equal(await loc('.table-'+key).inputValue(),value);
  }
  await loc('.pool-finish').click();
  await page.waitForFunction(()=>document.querySelector('.giuliano .rgb-status')?.dataset.source==='-230');
  assert.match(await status.innerText(),/^通过/);
  assert.deepEqual(errors,[]);
  console.log(browser.version(),'· menu changes and final layout 499');
}finally{await browser.close()}
