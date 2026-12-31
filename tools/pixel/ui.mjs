// Run after integrating the Pixel tab and checks in the gallery shell.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const out=process.argv[2];
const shots=async(page,name)=>{
  if(!out)return;
  await mkdir(out,{recursive:true});
  await page.locator('.pcp').screenshot({path:join(out,name+'.png'),animations:'disabled',timeout:20000});
};
async function run(zh) {
  const tab=await browser.newPage({viewport:zh?{width:390,height:850}:{width:1366,height:850}});
  tab.setDefaultTimeout(25000);
  const errors=[];
  tab.on('pageerror',e=>errors.push(e.message));
  tab.on('console',e=>{if(e.type()==='error')console.warn(e.text().slice(0,250))});
  // Check media identifiers and routes without fetching any video.
  await tab.route('**/*',r=>{
    const dest=new URL(r.request().url());
    if(dest.origin===base.origin)return r.continue();
    return r.fulfill({status:204,body:''});
  });
  const url=new URL((zh?'?lang=zh&':'?')+'pushSeed=1001#pixel',base);
  await tab.goto(url.href);
  const q=s=>tab.locator('.pcp '+s);
  const phase=(k,n)=>tab.waitForSelector('.pcp[data-event="'+k+'"][data-issued="'+n+'"]');
  const reset=n=>tab.waitForSelector('.pcp[data-seed="'+n+'"][data-event="check_actions"][data-issued="0"][aria-busy="false"]');
  async function metrics(){
    return await tab.evaluate(()=>{
      const q=s=>document.querySelector('.pcp '+s);
      const node=document.querySelector('.pcp');
      const line=q('.pcp-lines .on'),code=line?.querySelector('code')?.textContent;
      const rgb=q('.pcp-input').getContext('2d').getImageData(0,0,96,96).data;
      let digest=0;
      for(let i=0;i<rgb.length;i++)digest=Math.imul(digest^rgb[i],16777619)>>>0;
      const bounds=q('.pcp-scroll').getBoundingClientRect(),b=line?.getBoundingClientRect();
      return {...node.dataset,line:line?.dataset.key,code,loc:q('.pcp-at').textContent,
        selected:q('.pcp-history input').value,disc:q('.pcp-disc b').textContent,
        target:q('.pcp-goal b').textContent,score:q('.pcp-score').title,cam:q('.pcp-input').dataset.camera,
        path:q('.exec-path').textContent,digest,seen:!!b&&b.y>=bounds.y-2&&b.bottom<=bounds.bottom+2};
    });
  }
  async function fits(){
    const errors=await tab.evaluate(()=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+2)errors.push('page');
      const bench=document.querySelector('.pcp');
      for(const n of bench.querySelectorAll('.stage-head,.tools,.editor-head,.measure,.pcp-channel,.pcp-reading,.pcp-readout,.pcp-lab,.exec-bar,.pcp-docs,.pcp-targets')){
        if(n.offsetWidth&&n.scrollWidth>n.clientWidth+2)errors.push([n.className,n.clientWidth,n.scrollWidth]);
      }
      return errors;
    });
    assert.deepEqual(errors,[]);
  }
  await reset(1001);
  const initial=await metrics();
  console.log(zh?'zh':'en',initial);
  assert.equal(initial.line,initial.event);
  assert.equal(initial.line,'check_actions');
  assert.match(initial.path,/run_worker › check_actions/);
  assert.deepEqual([initial.issued,initial.cam],['0','0']);
  assert.ok(initial.seen);
  assert.equal(await q('.seed option').count(),550);
  await fits();
  await shots(tab,zh?'mobile':'desktop');
  await q('.pcp-channel button').last().click();
  assert.notEqual((await metrics()).digest,initial.digest);
  await q('.pcp-channel button').first().click();
  assert.equal((await metrics()).digest,initial.digest);
  await q('.exec-button').click();
  const first=q('.exec-list li button').first();
  assert.match(await first.innerText(),/Environment\.reset/);
  await first.click();
  await phase('reset',0);
  assert.equal((await metrics()).digest,initial.digest);
  await q('.pcp-call').click();
  await phase('make_observation',0);
  await q('.pcp-history input').evaluate((el,pos)=>{
    el.value=pos;el.dispatchEvent(new Event('input',{bubbles:true}));
  },initial.selected);
  const restored=await metrics();
  assert.equal(restored.code,initial.code);
  assert.equal(restored.digest,initial.digest);
  for(const event of ['model_step','_propagate','on_action_issued','step']){
    await q('.pcp-call').click();
    await phase(event,event==='step'?1:0);
    const s=await metrics();
    assert.equal(s.line,event);
    assert.ok(s.seen,JSON.stringify(s));
    assert.equal(s.cam,'0');
    assert.equal(s.digest,initial.digest);
    if(event==='step')assert.notEqual(s.disc,initial.disc);
    else assert.equal(s.disc,initial.disc);
  }
  await q('.pcp-at').click();
  assert.match(await q('.pcp-active').textContent(),/env\.step/);
  assert.ok((await q('.pcp-open').getAttribute('href')).endsWith('/eval_pusht.py#L100'));
  await q('.pcp-pick').selectOption('params.json');
  assert.match(await q('.pcp-file').textContent(),/44\.732683/);
  await q('.pcp-pick').selectOption('background.npz');
  assert.match(await q('.pcp-coord').textContent(),/\[48, 48\] = /);
  await fits();await shots(tab,zh?'luma-zh':'luma-en');
  await q('[data-pcp-view="targets"]').click();
  assert.equal(await q('.pcp-rows>div').count(),16);
  assert.equal(await q('.pcp-rows .pcp-extra').count(),8);
  await fits();await shots(tab,zh?'targets-zh':'targets-en');
  await q('[data-pcp-view="live"]').click();
  await q('.pcp-command').click();
  await phase('step',2);
  await q('.toggle').click();
  await tab.waitForFunction(()=>Number(document.querySelector('.pcp').dataset.issued)>=9);
  await q('.toggle').click();
  const paused=await metrics();
  assert.equal(paused.cam,'8');
  assert.notEqual(paused.digest,initial.digest);
  assert.equal(paused.line,paused.event);
  await tab.waitForTimeout(320);
  assert.deepEqual(await metrics(),paused);
  await q('.enlarge').click();
  await tab.waitForSelector('.pcp.expanded');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.locator('.pcp.expanded').count(),0);
  await q('.speed select').selectOption('finish');
  await q('.toggle').click();
  await tab.waitForSelector('.pcp[data-complete="true"]');
  const end=await metrics();
  assert.deepEqual([end.issued,end.success,end.event],['86','true','step']);
  assert.ok(+end.score>.95);
  await shots(tab,zh?'complete-zh':'complete-en');
  await q('.speed select').selectOption('slow');
  await q('.toggle').click();
  await phase('reset',0);
  await q('.toggle').click();
  await q('.reset').click();
  await reset(1001);
  assert.deepEqual(await metrics(),initial);
  await q('.seed select').selectOption('1002');
  await reset(1002);
  assert.equal(new URL(tab.url()).searchParams.get('pushSeed'),'1002');
  await q('.pcp-next').click();
  await reset(1003);
  if(!zh){
    await q('.seed select').selectOption('1179');
    await reset(1179);
    await q('.speed select').selectOption('finish');
    await q('.toggle').click();
    await tab.waitForSelector('.pcp[data-complete="true"]',{timeout:50000});
    const end=await metrics();
    assert.deepEqual([end.issued,end.success],['300','false']);
    await shots(tab,'timeout');
  }
  for(const width of zh?[320,360,430,680]:[800,821,900,1040,1200,1600]){
    await tab.setViewportSize({width,height:780});
    await fits();
    if(width===320)await shots(tab,'mobile-small');
  }
  await tab.locator('.check-toggle').click();
  await tab.waitForSelector('#run-checks:not([hidden])');
  await tab.locator('.notes').first().click();
  await tab.waitForSelector('.clip-selectors select');
  assert.equal(new URL(tab.url()).hash,'#notes-pixel');
  const groups=await tab.locator('.clip-selectors select').first().locator('option').count();
  assert.equal(groups,61);
  const inventory=await tab.evaluate(()=>{
    const entry=structuredClone(window.catalog.entries.find(e=>e.id==='pixel'));
    const groups=window.pixelArchive(entry,window.catalog.pixel,(en,zh)=>en);
    const robot=groups.filter(g=>g.name.startsWith('RoboTwin · '));
    const empty=entry.films.filter(f=>f.url?.includes('/place_empty_cup/'));
    const count=pattern=>entry.films.filter(f=>pattern.test(f.url)).length;
    return {all:entry.films.length,project:count(/\/assets\/video\//),repo:count(/\/assets\/news\//),
      montage:count(/highlights_grid\.mp4/),independent:entry.films.filter(f=>f.kind==='x').length,robot:robot.reduce((n,g)=>n+g.clips.length,0),
      count:robot.length,first:empty[0]?.url?.split('/').pop(),
      hasPush:entry.films.some(f=>f.url?.endsWith('/pcp_pusht.mp4'))};
  });
  assert.deepEqual(inventory,{all:588,project:82,repo:5,montage:1,independent:1,robot:499,count:50,first:'test-002.mp4',hasPush:true});
  assert.deepEqual(errors,[]);
  console.log(zh?'zh':'en','controls, source, review, RGB, fit and media route passed');
  await tab.close();
}
try{await run(false);await run(true)}finally{await browser.close()}
