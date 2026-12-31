// Exercise the actual worker and UI with an explicit checkout, with an
// optional real network run against the pinned public files.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const [checkout,site='http://127.0.0.1:4305/']=process.argv.slice(2);
assert(checkout,'Select the local checkout, or --remote to test live loading');
const root=new URL(site);
if(!['127.0.0.1','localhost','[::1]'].includes(root.hostname))throw Error('Local server only');
const spec=JSON.parse(readFileSync(new URL('../../docs/lab/elf3/pins.json',import.meta.url)));
const remote=checkout==='--remote';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--disable-background-networking','--renderer-process-limit=1','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.setDefaultTimeout(remote?125000:30000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    if(r.url().includes(spec.repo)){
      requests.push(r.url());
      if(!r.url().includes(spec.revision)||r.method()!=='GET')errors.push('Unexpected upstream request');
    }
    if(!['GET','HEAD'].includes(r.method()))errors.push('Unexpected write');
  });
  page.on('response',r=>{if(r.url().startsWith(root+'lab/')&&r.status()>=400)errors.push(r.url())});
  await page.addInitScript(()=>{
    window.framesSeen=0;
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(s.error)window.err=s.error;
          if(!s.elf)return;
          window.elf=s;window.framesSeen++;
          if(s.start)window.release=s;
        });
      }
    };
  });
  const q=s=>page.locator('.bench '+s).first();
  const snapshot=()=>page.evaluate(()=>{
    const s=window.elf;
    return {pos:Array.from(s.pos),rot:Array.from(s.rot),time:s.time,line:s.line,step:s.elf.motor};
  });
  const sync=()=>page.evaluate(()=>{
    const $=s=>document.querySelector('.bench '+s),s=window.elf;
    const fail=name=>{throw Error(name+' at '+s.time)};
    if(window.err)fail(window.err);
    if(s.pos.length!==99||s.rot.length!==297||!$('.robot-view')?.width)fail('pose');
    if($('.elapsed').textContent!==s.time||Math.round(parseFloat(s.time)*1e3)!==s.elf.motor)fail('clock');
    if(s.trace.ops.length!==Number($('.exec-bar').dataset.operations))fail('calls');
    if(s.line>=0){
      if(s.trace.ops.at(-1).line!==s.line||s.values[s.line]!==s.trace.ops.at(-1).value)fail('operation');
      if(+$('.listing .on .statement b')?.textContent!==s.line+1)fail('line');
      if($('.watch output').textContent!==s.values[s.line])fail('value');
    }else if($('.listing .on'))fail('stale line');
    const dots=[...document.querySelectorAll('.elf-soles i')];
    if(dots.length!==14||dots.some((el,i)=>el.classList.contains('lit')!==s.elf.touch.some(p=>p[0]===i)))fail('contacts');
    if(document.documentElement.scrollWidth>innerWidth+1)fail('overflow');
    const buttons=[...document.querySelectorAll('.elf-select,.elf-inspect,.elf-key,.stage .elapsed,.stage .home,.stage .pool-finish')]
      .map(el=>el.getBoundingClientRect()).filter(b=>b.width);
    for(const [i,a] of buttons.entries())for(const b of buttons.slice(i+1))
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
        fail('controls overlap');
  });
  const action=async s=>{
    const n=await page.evaluate(()=>window.framesSeen);
    await q(s).click();
    await page.waitForFunction(n=>window.framesSeen>n||window.err,n);
    await sync();
  };
  const ready=async num=>{
    await page.waitForFunction(n=>window.err||window.elf?.start&&window.elf.elf.number===n,num);
    assert.equal(await page.evaluate(()=>window.err),undefined);
    await q('.elf-select:enabled').waitFor();
    await sync();
  };
  for(const zh of [false,true]){
    const url=new URL(root.href);
    url.hash='elf3';
    url.searchParams.set('lang',zh?'zh':'en');
    if(zh)url.searchParams.set('elf','ccw');
    await page.setViewportSize(zh?{width:320,height:810}:{width:1340,height:920});
    const before=requests.length;
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await q('.elf-get').waitFor();
    assert.equal(requests.length,before);
    assert.equal(await page.evaluate(()=>document.documentElement.lang),zh?'zh-CN':'en');
    if(remote)await q('.elf-get').click();
    else await q('.elf-request input').setInputFiles(resolve(checkout));
    await ready(zh?9:4);
    const initial=await snapshot();
    const hashes=await page.evaluate(async()=>{
      const {elfModel,typed}=window.release;
      if(elfModel.shapes.length!==39||elfModel.pads.length!==14)throw Error('Model');
      return Promise.all(typed.map(async file=>{
        const data=new TextEncoder().encode(file.text);
        const hash=await crypto.subtle.digest('SHA-256',data);
        return [file.name,[data.length,Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')]];
      }));
    });
    assert.deepEqual(Object.fromEntries(hashes),spec.files);
    await action('.step');assert.equal((await snapshot()).step,0);
    await q('[data-version="guide"]').click();
    assert((await q('.guide-text').textContent()).includes('magic.py'));
    await q('[data-version="raw"]').click();
    for(const i of ['2','8','9','0']){
      await q('.elf-files select').selectOption(i);
      assert(await page.evaluate(i=>{
        const f=window.release.typed[+i];
        return f.text===document.querySelector('.compact').firstChild.data&&f.href===document.querySelector('.compact a').href;
      },i));
    }
    await q('[data-version="trace"]').click();
    await action('.elf-inspect');
    const inspected=await snapshot();
    assert.equal(inspected.step,2300);assert.notDeepEqual(inspected.pos,initial.pos);
    assert(await page.evaluate(()=>window.elf.trace.ops.at(-1).calls.some(c=>c.path.endsWith(' › HeuristicWalk.estimate'))));
    await q('.exec-button').click();
    assert.equal(await page.locator('.exec-list ol button').count(),await page.evaluate(()=>window.elf.trace.ops.length));
    await q('.exec-button').click();
    await action('.step');
    assert.deepEqual((await snapshot()).pos,inspected.pos);
    for(let i=0;i<16&&(await snapshot()).step===2300;i++)await action('.step');
    const next=await snapshot();
    assert.equal(next.step,2301);assert.notDeepEqual(next.rot,inspected.rot);
    await q('.toggle').click();
    await page.waitForFunction(()=>window.elf.elf.motor>2320);
    await q('.toggle').click();
    await page.waitForTimeout(250);
    const freeze=await snapshot();
    await page.waitForTimeout(140);
    assert.deepEqual(await snapshot(),freeze);await sync();
    await action('.pool-finish');
    const score=await page.evaluate(()=>window.elf.elf);
    assert.equal(score.motor,8000);
    assert.equal(typeof score.passed,'boolean');
    assert(score.width>0);
    if(zh)assert.equal(score.passed,score.width>=.20&&!score.reasons.length);
    console.log(zh?'zh':'en','Gate A',score.number,'pass',score.passed,'min width',score.width);
    await action('.reset');assert.deepEqual(await snapshot(),initial);
    await q('.elf-select').selectOption('manual');
    await ready(0);
    const rest=await snapshot();
    await page.keyboard.press('m');
    for(const key of ['2',']','P','W'])await q('[data-elf="'+key+'"]').click();
    for(let i=0;i<5;i++){
      await action('.step');
      assert(await page.evaluate(()=>window.elf.trace.ops.at(-1).calls.some(c=>c.path.endsWith(' › Controls.key'))));
    }
    for(let i=0;i<30&&(await snapshot()).step===0;i++)await action('.step');
    const start=await page.evaluate(()=>window.elf.elf);
    assert.equal(start.motor,1);
    assert.equal(start.mu,1);assert.equal(start.direction,30);assert.equal(start.cmd[0],.1);
    assert(Math.abs(Math.hypot(...start.force)-80)<1e-8);
    await q('.toggle').click();await page.waitForFunction(()=>window.elf.elf.motor>155);
    await q('.toggle').click();await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(()=>window.elf.elf.force),[0,0]);await sync();
    await action('.reset');assert.deepEqual(await snapshot(),rest);
    console.log('Manual input, push and reset verified');
  }
  assert(remote?requests.length>=20:!requests.length);
  assert.deepEqual(errors,[]);
  console.log('Worker, motion, calls, pause, source, contacts and layout verified. Pinned requests',requests.length);
}finally{await browser.close()}
