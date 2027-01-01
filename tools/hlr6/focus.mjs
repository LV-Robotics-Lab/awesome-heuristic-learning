// Confirm that direct links run to a real operation, including a later visual
// correction. The audit opens the same site in a clean, offline-only context.
import {launch} from './browser.mjs';
import {input,entries} from '../../docs/lab/hlr6/trials.js';
import manifest from '../../docs/lab/hlr6/manifest.js';
import {earlier} from '../../docs/lab/hlr6/pilot.js';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [root,target,dir,devLog] = process.argv.slice(2);
const {browser,page} = await launch(root);
const digest=s=>createHash('sha256').update(s).digest('hex');
const rows=[],requests=[],errors=[],network=[];
const runs=devLog?new Map(readFileSync(devLog,'utf8').trim().split('\n').map(line=>{
  const r=JSON.parse(line);return [r.case,r];
})):null;
const item=s=>page.locator('.bench.hlr6 '+s).first(),click=s=>item(s).click();
page.setDefaultTimeout(35000);
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{
  const path=new URL(r.url()).pathname;
  if(path.endsWith('outcomes.js'))requests.push(path);
  if(path.endsWith('p.zip')||path.endsWith('r6b.zip'))network.push(path);
});
async function resize(width){
  await page.setViewportSize({width,height:width<800?900:1000});
}
async function snap(id,dialog=false){
  if(!dir||dir==='-')return;
  mkdirSync(dir,{recursive:true});
  await (dialog?item('.r6-details'):page.locator('.bench.hlr6').first()).screenshot({path:join(dir,id+'.png')});
}
function write(){
  writeFileSync(target,JSON.stringify({browser:browser.version(),rows,requests,network,errors},null,2)+'\n');
}
async function state(){
  return page.evaluate(()=>{
    const root=document.querySelector('.bench.hlr6'),q=s=>root.querySelector(s);
    return {id:q('.table-layout').value,...q('.r6-deck').dataset,shown:q('.listing .on b')?.textContent,
      name:q('.program-size').textContent,focused:q('.r6-view').dataset.focus,
      time:q('.elapsed').textContent,top:q('.r6-status strong').textContent,
      detail:q('.r6-status span').textContent,entry:q('.exec-path')?.textContent,
      active:q('.toggle').textContent,mode:q('.r6-status').dataset.mode,
      width:window.innerWidth,scroll:document.documentElement.scrollWidth};
  });
}
async function ready(id){
  await item('.step:enabled').waitFor();
  const s=input(id),r=await state();
  const beta=s.revision==='r6b';
  assert.equal(id,r.id);
  assert.equal(await item('.table-block').inputValue(),String(s.group));
  assert.equal(await item('.table-task').inputValue(),s.task);
  assert.equal(await item('.table-layout').locator('option').count(),entries(s.group,s.index).length);
  assert.equal(await item('.table-shift').inputValue(),s.extra?'5':'0');
  assert.equal(r.name,beta?'4,986 B':'4,993 B');
  assert(network.at(-1).endsWith(beta?'/r6b.zip':'/p.zip'));
  assert(!errors.length);
  assert(r.width+1>=r.scroll);
  return r;
}
async function open(id,cue,locale='en',width=1400){
  await resize(width);
  const url=new URL(root);
  url.hash='jepa4993';url.searchParams.set('layout',id);
  if(cue)url.searchParams.set('cue',cue);
  url.searchParams.set('lang',locale);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  return ready(id);
}
async function select(selector,value,id){
  const old=await item(selector).elementHandle();
  await item(selector).selectOption(value);
  await page.waitForFunction(e=>!e.isConnected,old);
  return ready(id);
}
async function inspect(){
  await click('.r6-clocks');
  const panel=item('.r6-details');await panel.waitFor();
  const {width,scroll,joints,buttons}=await panel.evaluate(e=>({
    width:e.clientWidth,scroll:e.scrollWidth,
    joints:Array.from(e.querySelectorAll('tbody tr'),row=>Array.from(row.querySelectorAll('td'),c=>c.textContent)),
    buttons:Array.from(e.querySelectorAll('a[href*="cue=repair"]'),a=>[a.textContent,new URL(a.href).searchParams.get('cue')])
  }));
  assert.equal(joints.length,14);
  assert(joints.every(row=>row.length===4&&row.every(x=>x==='—'||Number.isFinite(Number(x)))));
  assert(scroll<=width+2,'Dialog overflow '+[scroll,width]);
  return buttons;
}

try{
  // Test real default motion preference on deep links. A cue must pause even
  // when the next live operation would otherwise run automatically.
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(const [cue,line,tick,count,locale,width] of [
    ['push',270,3898,0,'zh',1150],['photo-3',159,4221,0,'en',1280],
    ['repair',267,4221,1,'en',1440],['repair-2',267,8474,2,'zh',390]]){
    const r=await open('1-672',cue,locale,width);
    assert.equal(+r.arena,tick);assert.equal(+r.line,line);assert.equal(+r.shown,line);
    assert.equal(+r.fix,count);
    assert.equal(r.time,(.002*tick).toFixed(3)+' s');
    if(count)assert.equal(r.focused,'E');
    assert(!await item('.r6-view').isHidden());
    await snap('cue-'+cue);
    const r2=await state();
    assert.deepEqual(r,r2);
    const links=await inspect();
    assert.equal(links.length,count);
    if(count)assert.equal(links.at(-1)[1],cue);
    await snap('cue-'+cue+'-details',true);
    await click('.r6-details button');
    assert(!requests.length);
    rows.push({cue,locale,r,links});console.log(cue,r.top,r.detail);write();
  }
  if(runs){
    await page.emulateMedia({reducedMotion:'reduce'});
    const x=runs.get('b-41').checks.find(v=>v.id===1);
    assert(x,'Missing E centre test in the execution report');
    for(const prefix of ['b','p']){
      const layout=prefix+'-41',cue='check-'+x.image+'-E';
      const r=await open(layout,cue,prefix==='b'?'en':'zh');
      assert.equal(+r.line,266);
      assert.equal(+r.shown,266);
      assert.equal(+r.images,x.image);
      assert.equal(r.focused,'E');
      assert(r.detail.includes(prefix==='b'?'≤ 12 mm':'> 3 mm'));
      await snap('dev-cutoff-'+prefix);
      rows.push({cue,r});
      const q=await open(prefix+'-205','regrasp','en');
      assert.equal(+q.line,111);
      assert.equal(+q.shown,111);
      assert.equal(+q.model,runs.get(q.id).regrasp.model);
      assert.equal(+q.arena,runs.get(q.id).regrasp.tick);
      await snap('dev-regrasp-'+prefix);
      rows.push({cue:'regrasp',r:q});write();
    }
    for(const [layout,locale,width] of [['b-41','en',1320],['b-205','zh',320]]){
      await open(layout,null,locale,width);
      for(const id of [layout,layout.replace('b-','p-')]){
        if(id!==layout)await select('.table-block','p',id);
        const r=runs.get(id);
        assert(r&&r.revision===input(id).revision);
        await click('[data-version="raw"]');
        const source=digest(await item('.compact').evaluate(e=>e.firstChild.data));
        assert.equal(source,id.startsWith('b-')?earlier.source:manifest.source);
        await click('[data-version="trace"]');
        await click('.pool-finish');
        await item('.r6-deck[data-done="true"]').waitFor();
        const end=await state();
        assert.equal(+end.arena,r.steps);
        assert.equal(+end.images,r.trace.length);
        assert.equal(end.mode,r.result.passed?'pass':'fail');
        assert.equal(+end.shown,275);
        await snap('dev-'+id);
        const fixes=await inspect();
        await item('.r6-details [data-outcome]').waitFor();
        const records=await item('.r6-details').locator('[data-outcome]').evaluateAll(list=>list.map(e=>[e.dataset.outcome,e.lastChild.textContent]));
        assert.equal(records.length,3);
        assert.deepEqual(records.at(-1),[end.mode,end.time]);
        assert(requests.at(-1).endsWith('/pilot-outcomes.js'));
        const links=await item('.r6-details').locator('a[href*="cue=check-"],a[href*="cue=regrasp"]').count();
        assert.equal(links,2*(r.checks.length+Number(!!r.regrasp)));
        await snap('dev-'+id+'-details',true);
        await click('.r6-details button');
        rows.push({id,locale,source,end,fixes,records});console.log(id,end.mode,end.time);write();
      }
      const last=await select('.table-block','1','1-2');
      assert.equal(+last.images,0);
    }
  }
  assert(!errors.length);
} catch(e) {
  console.error(await state().catch(()=>null),errors);
  await page.screenshot({path:target+'.png'});throw e;
} finally {write();await browser.close()}
