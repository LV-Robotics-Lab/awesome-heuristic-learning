import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const [site='http://127.0.0.1:4216/',dir]=process.argv.slice(2);
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const p=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
p.on('pageerror',e=>console.error(e.message));
p.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,160))});
p.setDefaultTimeout(60000);
const q=s=>p.locator(s);
await p.addInitScript(()=>{
  window.Worker=class extends Worker{
    constructor(...args){super(...args);this.addEventListener('message',({data:d})=>{
      if(d.error)window.issue=d.error;
      if(d.turns){
        if(d.start)window.init=d;
        window.s=d;
        window.seq=(window.seq||0)+1;
      }
    })}
  };
});
async function shot(name){
  if(dir)await q('.bench').screenshot({path:dir+'/'+name+'.png'});
}
async function state(){
  return p.evaluate(()=>({
    time:s.time,line:s.line,calls:s.trace.ops.at(-1)?.calls?.map(c=>c.path),
    turns:s.turns.join(' '),word:s.word,phase:s.phase,n:s.checked,ticks:s.stepCount,
    done:s.done,last:s.last,ok:s.report?.ok,match:s.report?.verified,lang:document.documentElement.lang
  }));
}
async function wait(seq=0){
  await p.waitForFunction(i=>window.issue||window.seq>i&&(s.done||document.querySelector('.step:enabled')),seq);
  assert.equal(await p.evaluate(()=>window.issue),undefined);
  return state();
}
async function advance(selector,value){
  const seq=await p.evaluate(()=>window.seq||0);
  if(value)await q(selector).selectOption(value);
  else await q(selector).click();
  return wait(seq);
}
async function layout(width){
  await p.setViewportSize({width,height:920});
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const bad=await p.evaluate(()=>{
    const measured='.stage-head strong,.stage-head .elapsed,.hand-modes,.dex-options,.measure>span,.pool-finish,.dex-check,.home,.dex-hud';
    const els=[...document.querySelectorAll(measured)].filter(el=>el.offsetHeight);
    const rect=x=>x.getBoundingClientRect();
    const list=[];
    for(const [i,el] of els.entries()){
      const a=rect(el);
      if(a.right>innerWidth+.5||a.left<0||el.scrollWidth>el.clientWidth+2)list.push(el.className||el.textContent);
      for(const other of els.slice(i+1)){
        const b=rect(other);
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          list.push([el.className,other.className]);
      }
    }
    if(document.documentElement.scrollWidth>innerWidth+1)list.push('body');
    return list;
  });
  if(bad.length)console.error('layout',width,bad);
  return bad;
}
try{
  const errors=[];
  for(const lang of ['en','zh']){
    const suffix=lang==='zh'?'?lang=zh':'';
    await p.goto(site+suffix+'#dexcuber');
    let d=await wait();
    if((await q('.toggle').innerText()).match(/Pause|暂停/))await q('.toggle').click();
    d=await advance('.reset');
    console.log(lang,d.lang,d.time,d.ticks,d.turns,d.calls?.length);
    assert.equal(d.ticks,0);
    assert.equal(d.word,"R U2 R'");
    assert.equal(d.line,0);
    assert(d.calls.some(e=>e.includes('describe › planner.plan')));
    await shot(lang+'-start');
    d=await advance('.step');
    assert.equal(d.line,1);
    d=await advance('.step');
    assert(d.calls.some(x=>x.includes('hold › step › servo.drive')));
    d=await advance('.step');
    assert.equal(d.ticks,1);
    assert(d.calls.some(x=>x.endsWith('mj_step')));
    d=await advance('.dex-check');
    assert.equal(d.n,1);
    assert.equal(d.last.matched,54);
    assert.equal(d.line,9);
    assert(d.calls.some(x=>x.includes('audit.check › observer.evaluate')));
    for(const width of [1440,1120,1024,960,880,822,820,768,540,430,390,360,320]){
      const bad=await layout(width);
      if(bad.length)errors.push({width,lang,bad});
      if(bad.length||[320,1440].includes(width))await shot(lang+'-'+width);
    }
    await q('.dex-close').click();await shot(lang+'-close');
    await layout(1440);
    d=await advance('.pool-finish');
    assert.equal(d.ok,true);assert.equal(d.match,4);assert.equal(d.ticks,1944);
    await shot(lang+'-done');
    await q('[data-version="raw"]').click();
    assert(await q('.compact').innerText().then(s=>s.includes('audit.check(i+1,tilt,true)')));
    await q('[data-version="trace"]').click();
    d=await advance('.dex-word','ua');
    assert.equal(d.turns.split(' ').length,12);
    await q('.dex-word').selectOption('custom');
    await q('.dex-form input').fill("R U2 R'");
    const n=await p.evaluate(()=>window.seq);
    await q('.dex-form [type=submit]').click();
    d=await wait(n);assert.equal(d.word,"R U2 R'");
    await q('[data-hand="ball"]').click();
    await p.waitForFunction(()=>location.hash==='#ball'&&document.querySelector('.duration'));
    assert(!p.url().includes('scramble='));
    await q('.step:enabled').waitFor();
    for(const width of [1440,960,822,390,320]){
      const bad=await layout(width);
      if(bad.length)errors.push({width,lang,bad});
    }
    await layout(1440);
    console.log(lang,'plan, hold, 1 ms, landing, solved, source, new scramble and single ball');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
