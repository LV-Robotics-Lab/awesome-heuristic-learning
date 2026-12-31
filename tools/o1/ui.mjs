// Browser exercise on an isolated test context. The site and author requests are unmodified.
import assert from 'node:assert/strict';
import {launch,site} from './context.mjs';
const {page,browser,errors}=await launch(),bumps=[];
const el=s=>page.locator('.bench.o1 '+s);
const click=s=>el(s).first().click();
const choose=(s,v)=>el(s).selectOption(v);
const status=()=>page.locator('.bench.o1').evaluate(x=>({...x.dataset}));
async function wait(st){
  await page.waitForFunction(values=>{
    const root=document.querySelector('.bench.o1');
    if(!root)return false;
    if(root.querySelector('.rv-wait small'))throw Error(root.querySelector('.rv-wait').innerText);
    return Object.entries(values).every(([k,v])=>root.dataset[k]===String(v));
  },st,{timeout:75000});
}
async function step(tag){
  await click('.step');
  await wait({event:tag});
}
async function size(){
  const overs=await page.locator('.bench.o1').evaluate(root=>[...root.querySelectorAll(
    '.stage-head,.measure,.editor-head,.o1-feed,.tools,.o1-speed,.o1-view,.o1-eye,.watch,.o1-address,.o1-matrix'
  )].filter(s=>s.clientWidth&&s.scrollWidth>s.clientWidth+2)
    .map(s=>[s.className,s.clientWidth,s.scrollWidth]));
  if(overs.length)bumps.push(overs);
}
async function snapshot(name){
  if(!process.env.O1_SCREENS)return;
  await page.waitForTimeout(180);
  await page.locator('.bench.o1').screenshot({path:process.env.O1_SCREENS+'/'+name+'.png'});
}
await page.goto(site.href+'?course=up16#o1',{waitUntil:'domcontentloaded'});
try{
  await wait({ready:true,tick:0,mode:'trace'});
  assert.equal(await page.locator('.lab-tabs a[href="#o1"]').count(),0);
  assert.equal(await el('.walking-picker').inputValue(),'o1');
  assert.equal(await el('.o1-course option').count(),16);
  assert.equal(await el('.o1-joint option').count(),29);
  await size();await snapshot('start');
  await step('input');
  assert.equal(await el('.o1-goal-read output').textContent(),'—');
  if((await status()).jspi==='true'){
    await step('project');
    await wait({line:62,clock:0});
    assert.equal(await el('.o1-force-read output').textContent(),'—');
    await step('exp');
    // Reset while the controller is suspended inside an imported exponential.
    await click('.reset');await wait({tick:0,event:'reset'});
    await step('input');await step('project');await step('exp');
  }
  await step('action');
  assert.equal(await el('.o1-goal-read output').textContent(),'—');
  await step('targets');await step('pd');
  assert.notEqual(await el('.o1-goal-read output').textContent(),'—');
  await step('pla');await step('physics');await wait({clock:0.005});
  await click('.exec-button');
  assert.equal(await el('.exec-list li').count(),8);
  assert.ok((await el('.exec-list li').nth(6).innerText()).includes('jacobian'));
  await el('.exec-list li button').nth(1).click();await wait({event:'project',clock:0});
  await click('.rv-location');await wait({mode:'raw'});
  assert.equal(await el('.rv-rawbar select').inputValue(),'hl/feedback.c');
  assert.equal(await el('.rv-srcrow.rv-hot i').textContent(),'62');
  await click('[data-version="guide"]');
  assert.ok((await el('.rv-guide').innerText()).includes('Supervised imitation'));
  await click('[data-version="trace"]');
  await el('.o1-review input').evaluate(input=>{input.value=input.max;input.dispatchEvent(new Event('input'))});
  await wait({event:'physics',clock:.005});
  await choose('.o1-joint','10');
  await click('.o1-mix');await wait({mode:'raw'});
  assert.equal(await el('.o1-address input').last().inputValue(),'10');
  assert.match(await el('.o1-byte').textContent(),/^weight\[\d+, 10\]/);
  assert.match(await el('.o1-contribution').textContent(),/WASM output/);
  assert.match(await el('.o1-sha').textContent(),/55facddc1d/);
  await choose('.o1-address select','lift');
  assert.match(await el('.o1-byte').textContent(),/^lift\[0\]/);
  await click('[data-version="trace"]');
  await click('.o1-rails');
  assert.equal(await el('.o1-rails').getAttribute('aria-pressed'),'true');
  await click('.o1-eye');assert.ok(await el('.o1-diagnose').isVisible());await click('.o1-eye');
  await click('.enlarge');assert.ok(await page.locator('.o1.expanded').count());await click('.enlarge');
  await click('.reset');await wait({event:'reset'});
  await choose('.speed select','trace');await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.o1').dataset.cursor>2);
  await click('.toggle');await page.waitForTimeout(120);
  const was=await status();await page.waitForTimeout(380);
  assert.deepEqual(await status(),was);
  await choose('.speed select','1');await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.o1').dataset.tick>=94);
  await click('.toggle');await page.waitForTimeout(130);
  await snapshot('climb');
  await click('.rv-end');await wait({tick:600,outcome:'window',done:true});
  assert.equal((await status()).event,'sense');
  await choose('.o1-plan','edge');await wait({tick:0,event:'reset'});
  await click('.rv-end');await wait({done:true});
  const stop=await status();
  console.log('Edge mode',stop.outcome,stop.tick,stop.clock);
  assert.equal(stop.outcome,'front');
  await choose('.o1-plan','test');await wait({plan:'test',tick:0});
  await choose('.o1-course','gap22');await wait({course:'gap22',tick:0});
  await click('.rv-end');await wait({tick:187,done:true,event:'ground',outcome:'fall'});
  assert.equal(await el('.exec-bar').getAttribute('data-operations'),'18');
  assert.ok(!await el('.listing [data-tag=sense]').evaluate(x=>x.classList.contains('ran')));
  await snapshot('gap22');
  await choose('.o1-plan','reverse');await wait({tick:0,course:'flat',plan:'reverse'});
  await click('.rv-end');await wait({tick:220,outcome:'window'});
  assert.match(await el('.o1-end').textContent(),/4\.10/);
  await choose('.o1-plan','change');await wait({course:'up18',tick:0});
  await click('.rv-end');await wait({tick:250,outcome:'window'});
  assert.equal(await el('.o1-mu').inputValue(),'55');
  await choose('.o1-plan','test');await choose('.o1-mu','65');await wait({tick:0,event:'reset'});
  await click('.o1-dir');await step('input');
  await click('.o1-home');await page.keyboard.down('s');
  await page.waitForFunction(()=>+document.querySelector('.o1').dataset.tick>5);
  await page.keyboard.up('s');await page.waitForTimeout(150);
  const back=await status();assert.ok(+back.tick>5&&+back.tick<80);
  await page.waitForTimeout(260);assert.deepEqual(back,await status());
  await choose('.o1-course','up18');
  await page.locator('.check-toggle').click();
  assert.equal(await page.locator('.check-toggle').getAttribute('aria-expanded'),'true');
  await page.locator('.check-toggle').click();
  await choose('.walking-picker','g1nav');
  await page.locator('.g1-skill').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('o1Mu'),null);
  await page.locator('.g1-skill').selectOption('14');
  await wait({ready:true,course:'up16',tick:0});
  assert.equal(new URL(page.url()).hash,'#o1');
  await page.setViewportSize({width:393,height:850});
  await page.locator('#lang').click();
  await page.waitForFunction(()=>document.documentElement.lang==='zh-CN'&&
    document.querySelector('.o1[data-ready="true"] .toggle')?.textContent.includes('运行'));
  await size();await snapshot('zh-mobile');
  await click('.step');await wait({tick:1,event:'input'});
  await click('.o1-eye');await size();await click('.o1-eye');
  await click('[data-version="raw"]');await wait({mode:'raw'});
  await choose('.rv-rawbar select','docs/assets/feedback.bin');
  for(const width of [320,378,570,820,900,1080,1320]){
    await page.setViewportSize({width,height:850});
    await page.waitForTimeout(80);await size();
  }
  assert.deepEqual(bumps,[]);
  assert.deepEqual(errors,[]);
  console.log('Verified UI, stops, calls, reset, table, review, routes, held keys, failure and two languages in',browser.version());
}finally{
  if(errors.length||bumps.length)console.error({errors,bumps});
  await browser.close();
}
