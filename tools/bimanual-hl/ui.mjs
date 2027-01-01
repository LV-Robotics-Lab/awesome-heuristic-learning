import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {launch} from './serve.mjs';
import {protocol} from '../../docs/lab/bimanual-hl/lines.js';
import {upstream} from '../../docs/lab/bimanual-hl/sources.js';
const output=process.argv[2],ledger=!!process.env.BI_LEDGER;
const short=!!process.env.BI_SHORT,remote=!!process.env.BI_REMOTE,bad=!!process.env.BI_BAD;
const screenshots=process.env.BI_SCREEN;

await launch(async(page,origin,browser)=>{
  const report={browser,mode:ledger?'full local log':remote?'public':bad?'manual match':'local',checks:[],sizes:[]};
  const selector='.bench.bimanual-hl',b=page.locator(selector);
  const query=s=>b.locator(s),click=s=>query(s).click(),pick=(s,v)=>query(s).selectOption(v);
  const state=()=>b.evaluate(e=>({...e.dataset,cursor:e.querySelector('.rv-seek').value}));
  const shot=async name=>{if(screenshots)await b.screenshot({path:resolve(screenshots,name+'.png'),animations:'disabled'})};
  const wait=async expected=>{
    await page.waitForFunction(({q,w})=>{
      const el=document.querySelector(q);
      if(!el)return false;
      const d={...el.dataset,cursor:el.querySelector('.rv-seek').value};
      return el.querySelector('.rv-wait small')||Object.entries(w).every(([k,v])=>d[k]===String(v));
    },{q:selector,w:expected},{timeout:210000});
    if(await query('.rv-wait small').count())throw Error(await query('.rv-wait').innerText());
    const s=await state(),r=await query('.rv-row.on').evaluate(e=>({...e.dataset,value:e.querySelector('output')?.textContent}));
    const loc=protocol(s.revision,s.bimanual==='recorded')[s.operation];
    assert.equal(r.source,loc.file);assert.equal(+r.number,loc.line);
    assert.equal(r.value,await query('.watch output').textContent());
    const result={operation:s.operation,revision:s.revision,cycle:s.cycle,steps:s.steps,verdict:s.verdict,
      key:loc.file+'#L'+loc.line,angle:s.angle};
    console.log(JSON.stringify(result));report.checks.push(result);
    return s;
  };
  const goto=async(url)=>page.goto(origin+'/?'+url+'#bimanual-hl',{waitUntil:'domcontentloaded'});
  async function line(){
    await click('[data-version="raw"]');
    const {key}=report.checks.at(-1),[file,n]=key.split('#L');
    assert.equal(await query('.rv-raw select').inputValue(),file);
    assert.equal(await query('.rv-srcrow.rv-hot i').textContent(),n);
    assert((await query('.rv-raw a').getAttribute('href')).endsWith('/'+upstream.rev+'/'+key));
    await click('[data-version="guide"]');
    assert.match(await query('.rv-guide .rv-hot h4').textContent(),new RegExp('^L'+n+' '));
    await click('[data-version="trace"]');
  }
  async function size(name,width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const item=await b.evaluate(el=>{
      const w=el.getBoundingClientRect().width,overflow=[],overlap=[];
      for(const sel of ['.bh-switch','.bh-tabs','.bh-bottom','.stage-head','.bh-cameras']){
        const node=el.querySelector(sel);
        if(!node?.clientWidth)continue;
        if(node.scrollWidth>node.clientWidth+2)overflow.push([sel,node.scrollWidth,node.clientWidth]);
        const kids=Array.from(node.children,k=>k.getBoundingClientRect()).filter(r=>r.width);
        for(let i=1;i<kids.length;i++)if(kids[i].left+1<kids[i-1].right)overlap.push(sel);
      }
      return {width:w,viewport:innerWidth,overflow,overlap};
    });
    report.sizes.push({name,...item});await shot(name);
    assert(item.width<=width);assert.deepEqual(item.overflow,[]);assert.deepEqual(item.overlap,[]);
  }
  async function snapshot(){
    const data=await state(),cursor=data.cursor;
    await page.waitForTimeout(400);const after=await state();
    assert.equal(after.cursor,cursor);assert.equal(after.steps,data.steps);assert.equal(after.angle,data.angle);
  }
  if(!bad&&!remote&&!ledger){
    await goto('lang=en&layout=14&revision=r13');
    await wait({operation:'reset',steps:20});await line();
    assert.equal(await query('.table-source').inputValue(),'bimanual-hl');
    await size('desktop',1420,1000);
    await size('phone',390,844);
    await size('narrow',346,760);
    await page.setViewportSize({width:1450,height:1000});
    await click('.step');await wait({operation:'policy',cycle:1});await line();
    await pick('.bh-jump','camera');
    await page.waitForFunction(q=>!!document.querySelector(q+' [data-camera="overview"]:enabled'),selector);
    await click('[data-camera="overview"]');await shot('rgb');
    await click('.bh-back');
    await b.evaluate(node=>new Promise((ok,no)=>{
      const toggle=node.querySelector('.toggle');
      const timer=setTimeout(()=>{watch.disconnect();no(Error('No paused sample'))},30000);
      const watch=new MutationObserver(()=>{
        if(node.dataset.operation==='audit'&&node.classList.contains('playing')){
          watch.disconnect();clearTimeout(timer);toggle.click();ok();
        }
      });
      watch.observe(node,{attributes:true});toggle.click();
    }));
    const before=await wait({operation:'audit'});
    await snapshot();await shot('approach');
    await click('.bh-one');
    await wait({operation:'audit',steps:Number(before.steps)+1});await snapshot();await line();
    await click('[data-tab="calls"]');await shot('calls');
    assert.match(await query('.bh-call.here').first().innerText(),/check_after_step/);
    await click('[data-tab="sensors"]');await shot('sensors');
    assert.match(await query('.bh-scroll').innerText(),/privileged_geometry[\s\S]+null/);
    await click('[data-tab="view"]');
    await pick('.bh-revision','v1');await wait({operation:'reset',revision:'v1'});
    await click('.rv-end');await wait({done:true,operation:'error',verdict:'key-error'});await line();await shot('v1');
    if(!short){
      await goto('lang=zh&layout=14&revision=r13&cue=unhook');
      await wait({phase:'unhook'});await snapshot();await shot('unhook');
      await click('.bh-dots');await pick('.bh-view','latch');await shot('latch');
      await click('[data-tab="sensors"]');
      assert.match(await query('.bh-scroll').innerText(),/privileged_geometry[\s\S]+null/);
      await click('[data-tab="view"]');
      await pick('.bh-jump','sweep');await wait({phase:'sweep'});await shot('sweep');
      await pick('.bh-jump','verdict');await wait({operation:'open'});await line();
      await click('.rv-end');await wait({done:true,operation:'verdict',verdict:'pass'});
      await line();await shot('r13');
      await click('.rv-prev');await snapshot();await click('.step');await wait({done:true});
      await click('.bh-next');await wait({operation:'reset',revision:'r12'});
      await click('.rv-end');await wait({done:true,operation:'verdict',verdict:'fail'});await shot('r12');
      await click('[data-tab="diff"]');await shot('versions');
      assert.equal(await query('.bh-result').count(),3);
    }
  }
  await goto('lang=zh&sight=trial'+(ledger?'&ledger=1':''));
  if(ledger){
    await query('.bh-missing input').first().setInputFiles(resolve(process.env.BI_ORIG,upstream.trial));
  }
  if(bad){
    const key='policy_trace.jsonl';
    await query('.bh-missing input').last().setInputFiles(resolve(process.env.BI_ORIG,upstream.trial,key));
  }
  await wait({operation:'restore',revision:'r12'});
  await pick('.bh-jump','camera');await page.waitForFunction(q=>!!document.querySelector(q+' .bh-photo:not([hidden])'),selector);
  await shot('recorded');
  await click('.rv-end');await wait({done:true,operation:'verified',verdict:'pass'});await line();
  await click('[data-tab="diff"]');await shot('recorded-digest');
  assert.match(await query('.bh-scroll').innerText(),/65 \/ 65/);
  assert.match(await query('.bh-scroll').innerText(),/f455295d407b5bbce41e02345ab315d51991b23ed32b54ed270c8025e2309ab9/);
  if(ledger)assert.match(await query('.bh-scroll').innerText(),/1253/);
  await click('[data-tab="view"]');await size('trial-phone',390,844);
  if(!bad&&!remote&&!ledger){
    await click('[data-tab="diff"]');
    await query('a.bh-link[href*="rect=411"]').click();
    await wait({operation:'restore'});
    await click('.rv-end');await wait({done:true,operation:'verified',verdict:'fail'});
    await click('[data-tab="diff"]');await shot('recorded-411');
    assert.match(await query('.bh-scroll').innerText(),/4\.11\.0/);
    await query('a.bh-link[href*="jpeg=pillow"]').click();
    await wait({operation:'restore'});await click('.rv-end');await wait({done:true,operation:'verified',verdict:'fail'});
    await click('[data-tab="diff"]');await shot('recorded-411-pillow');
    assert.match(await query('.bh-scroll').innerText(),/Pillow 12/);
    assert.match(await query('.bh-scroll').innerText(),/26 \/ 65/);
    await query('a.bh-link[href*="rect=413"]').click();
    await wait({operation:'restore'});await click('.rv-end');await wait({done:true,operation:'verified',verdict:'fail'});
    await click('[data-tab="diff"]');await shot('recorded-413');
    assert.match(await query('.bh-scroll').innerText(),/52 \/ 65/);
    await pick('.table-source','libero-67kb');await page.waitForSelector('.bench.libero-67kb')}
  if(output)writeFileSync(output,JSON.stringify(report,null,2)+'\n');
});
