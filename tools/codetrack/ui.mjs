// Exercise the real published controls with one Chrome page and worker.
// Usage: HP_BROWSER=chrome node tools/codetrack/ui.mjs http://127.0.0.1:4304/
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {files} from '../../docs/lab/codetrack/source.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4304/');
if(!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Use a local preview');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1','--disk-cache-size=1048576'
]});
const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
page.setDefaultTimeout(38000);
const errors=[],warnings=[],q=s=>page.locator(s);
page.on('pageerror',err=>errors.push(err.message));
page.on('console',m=>{if(m.type()==='warning')warnings.push(m.text())});
const cycle=(n,count)=>q('.exec-bar[data-cycle="'+n+'"]'+(count?'[data-operations="'+count+'"]':'')).waitFor({state:'attached'});
const stamp=()=>q('.elapsed').textContent();
const ankle=()=>q('.ct-ankle b').allTextContents();
const measurements=()=>q('.measure b').allTextContents();
const home=async()=>{
  await q('.step:enabled').waitFor();await cycle(0);
  assert.equal(await stamp(),'0.000 s');
  assert.deepEqual(await measurements(),['0 / 3721','—','—']);
  assert.deepEqual(await ankle(),['—','—','—']);
  assert.equal(await q('.g1-outcome').textContent(),'');
};
const finish=async expected=>{
  await q('.pool-finish').click();
  await q('.pool-finish').waitFor({state:'hidden'});
  assert.deepEqual(await measurements(),['3721 / 3721',...expected]);
  assert.equal(await stamp(),'18.600 s');
  assert.match(await q('.g1-outcome').textContent(),/Complete|完成/);
  await q('.step:disabled').waitFor({state:'visible'});
  await q('.reset').click();await home();
};
async function fit(){
  for(const width of [1440,1180,1024,960,862,821,768,448,415,375,360,320]){
    await page.setViewportSize({width,height:920});
    const trouble=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const failures=[],stage=document.querySelector('.stage').getBoundingClientRect();
      for(const key of ['.stage-head','.measure','.watch','.tools','.editor-head','.exec-bar','.ct-files']){
        const el=document.querySelector(key);
        if(!el||!el.offsetWidth)continue;
        if(el.scrollWidth>el.clientWidth+1)failures.push(key+' overflows by '+(el.scrollWidth-el.clientWidth));
      }
      const list=[...document.querySelectorAll('.stage-head select,.elapsed,.ct-probes,.ct-ankle,.pool-finish,.home,.g1-inspect,.measure')]
        .filter(e=>e.offsetWidth);
      for(const [i,el] of list.entries()){
        const r=el.getBoundingClientRect();
        if(r.left<stage.left-1||r.right>stage.right+1)failures.push(el.className+' outside stage');
        for(const other of list.slice(i+1)){
          const s=other.getBoundingClientRect();
          if(s.left<r.right&&s.right>r.left&&s.top<r.bottom&&s.bottom>r.top)
            failures.push(el.className+' overlaps '+other.className);
        }
      }
      return failures;
    });
    assert.deepEqual(trouble,[],width+'px · '+trouble);
  }
  await page.setViewportSize({width:1440,height:930});
}
async function inspectLine(file,line,needle){
  await page.waitForFunction(([file,line,needle])=>{
    const range=Array.from(CSS.highlights.get('ct-line')||[])[0];
    const label=document.querySelector('.ct-anchor')?.textContent;
    return label?.startsWith(file+' · L'+line)&&range?.toString().includes(needle);
  },[file,line,needle]);
  assert(await q('.compact').isVisible());
}
async function source(){
  await q('[data-version=raw]').click();
  await inspectLine('native.cpp',70,'qfrc_applied');
  await q('.step').click();
  await inspectLine('native.cpp',79,'mj_step');
  assert.equal(await stamp(),'0.401 s');
  const select=q('.ct-files select');
  await select.selectOption('live');await inspectLine('episode.js',120,'mj_step');
  await q('.step').click();await inspectLine('episode.js',118,'apply');
  assert.equal(await stamp(),'0.401 s');
  for(const [key,[path,length,digest]] of Object.entries(files)){
    if(key==='dance')continue;
    await select.selectOption(key);
    await page.waitForFunction(n=>document.querySelector('.compact').firstChild.textContent.length>n/2,length);
    await page.waitForFunction(path=>document.querySelector('.original-link').href.endsWith(path),path);
    const sha=await q('.compact').evaluate(async raw=>{
      const bytes=new TextEncoder().encode(raw.firstChild.textContent);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    });
    assert.equal(sha,digest,key);
  }
  await select.selectOption('auto');await inspectLine('native.cpp',70,'qfrc_applied');
  await fit();
  await q('[data-version=trace]').click();await cycle(81,14);
  await q('.exec-button').click();
  const trace=await q('.exec-list').innerText();
  for(const path of ['Tracker.update › balance › yawSolve ×2','apply › actuate','mj_step'])assert.ok(trace.includes(path),path);
  await q('.exec-button').click();
}
async function step(){
  for(let j=1;j<=21;j++){
    await q('.step').click();await cycle(1,j);
    assert.equal(await stamp(),(Math.max(0,Math.floor((j-11)/2))*.001).toFixed(3)+' s');
    for(const [index,value] of (await ankle()).entries())assert.equal(value==='—',j<[2,10,12][index]);
  }
  await q('.step').click();await cycle(2,1);
  assert.equal(await stamp(),'0.005 s');
  await q('.reset').click();await home();
}
async function pause(){
  await q('.toggle').click();
  await page.waitForFunction(()=>Number.parseFloat(document.querySelector('.elapsed')?.textContent)>.1);
  await q('.toggle').click();await page.waitForTimeout(200);
  const value=await stamp();await page.waitForTimeout(250);
  assert.equal(await stamp(),value);
  await q('.reset').click();await home();
}
async function choose(selector,value){
  await q(selector).selectOption(value);
  await q('.step:enabled').waitFor();
}
try{
  // The correct-length, wrong-digest clip must block the run, with no silent
  // fallback. Retry below uses the genuine remote file.
  const bad='**/g1/dance1_subject3.csv';
  await page.route(bad,r=>r.fulfill({status:200,body:Buffer.alloc(files.dance[1]),
    headers:{'access-control-allow-origin':'*','content-type':'text/csv'}}),{times:1});
  await page.goto(new URL('#codetrack',base).href,{waitUntil:'domcontentloaded'});
  await q('.failure button').waitFor();
  assert(warnings.some(m=>m.includes('digest mismatch')),warnings.join(' '));
  assert.equal(await q('.step').isDisabled(),true);
  await q('.failure button').click();await home();
  assert.equal(await q('.g1-condition option').count(),14);
  assert.equal(await q('.g1-trial option').count(),5);
  assert.match(await q('.ct-film').getAttribute('href'),/media\/sim_vs_real\.mp4$/);
  await q('.check-toggle').click();
  await q('#run-checks a[href$="/codetrack/trials.csv"]').waitFor();
  await q('.check-toggle').click();
  await step();await pause();
  await q('.g1-inspect').click();await cycle(101,7);
  assert.equal(await stamp(),'0.500 s');
  assert.match(await q('.exec-path').textContent(),/yawSolve/);
  await q('[data-version=raw]').click();await inspectLine('Rules.h',99,'pitch=');
  await q('.ct-files select').selectOption('live');
  await inspectLine('controller.js',177,'balance');
  await q('[data-version=guide]').click();
  assert.match(await q('.guide-text').textContent(),/dance/);
  await q('[data-version=trace]').click();
  await finish(['6.98°','17.6°']);
  console.log('Integrity failure, retry, first 21 events, pause and nominal finish OK');
  await choose('.g1-condition','push');await home();
  await choose('.g1-trial','44');await home();
  await q('.g1-inspect').click();await cycle(81,12);
  assert.equal(await stamp(),'0.400 s');
  assert.match(await q('.g1-air').textContent(),/100 N/);
  await fit();await source();await finish(['7.00°','17.7°']);
  console.log('Side push, original source, running source and nested calls OK');
  await q('#lang').click();await page.waitForFunction(()=>document.documentElement.lang==='zh-CN');
  await home();await choose('.g1-condition','noise_delay20');await home();
  await q('.g1-inspect').click();await cycle(101,7);
  await fit();await finish(['7.22°','17.6°']);
  console.log('Chinese UI, responsive widths and combined disturbance OK');
  await choose('.g1-skill','7');
  assert.equal(new URL(page.url()).hash,'#zero-nn-g1');
  assert.equal(new URL(page.url()).searchParams.get('condition'),null);
  assert.equal(new URL(page.url()).searchParams.get('trial'),null);
  assert.equal(await q('.g1-trial option').count(),64);
  await q('.g1-inspect').click();await q('.elapsed').getByText('2.500 s').waitFor();
  await choose('.g1-skill','9');await home();
  assert.equal(await q('.g1-condition').inputValue(),'nominal');
  assert.equal(await q('.g1-trial').inputValue(),'42');
  await choose('.g1-skill','0');
  assert.equal(new URL(page.url()).hash,'#g1walk');
  assert.equal(await q('.g1-condition').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Recovered G1 push test, dance and keyboard movement switching OK');
}finally{await browser.close()}
