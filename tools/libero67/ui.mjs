/** Exercise the registered program, selector, cameras, Python stops and paired run. */
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {launch} from './serve.mjs';
import {files} from '../../docs/lab/libero67/files.js';
import {locations} from '../../docs/lab/libero67/lines.js';

const [policy,libero,out]=process.argv.slice(2);
if(!libero)throw Error('Usage: node ui.mjs <policy> <LIBERO> [report.json]');
const bad=!!process.env.L67_BAD,remote=!!process.env.L67_REMOTE;
assert(!(bad&&remote));
const images=process.env.L67_SCREEN;
const digest=data=>createHash('sha256').update(data).digest('hex');

await launch(policy,libero,async(page,origin,chrome)=>{
  const report={chrome,sources:bad?'picker':remote?'public':'local',cases:[],sizes:{}};
  const registered='.bench.libero-67kb',bench=page.locator(registered);
  const query=s=>bench.locator(s);
  const click=s=>query(s).click();
  const pick=(s,v)=>query(s).selectOption(v);
  const state=()=>bench.evaluate(e=>({...e.dataset,cursor:e.querySelector('.rv-seek').value}));
  const shot=async name=>{if(images)await bench.screenshot({path:resolve(images,name+'.png'),animations:'disabled'})};
  const canvas=async(sel='.l67-front')=>query(sel).evaluate(async c=>{
    const pix=c.getContext('2d').getImageData(0,0,256,256).data;
    const bytes=new Uint8Array(3*256*256);
    for(let i=0,j=0;i<pix.length;i+=4){
      bytes[j++]=pix[i];bytes[j++]=pix[i+1];bytes[j++]=pix[i+2];
    }
    const h=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('');
  });
  const external=new Set();
  page.on('response',r=>{
    if(r.url().startsWith('https:')&&r.ok())external.add(r.url());
  });
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))console.error(m.text().slice(0,310))});
  page.on('pageerror',e=>console.error(e.message.slice(0,300)));
  const wait=async want=>{
    await page.waitForFunction(({w,q})=>{
      const b=document.querySelector(q);
      if(!b)return false;
      const d={...b.dataset,cursor:b.querySelector('.rv-seek').value};
      return b.querySelector('.rv-wait small')||Object.entries(w).every(([k,v])=>d[k]===String(v));
    },{w:want,q:registered},{timeout:remote?180000:55000});
    if(await query('.rv-wait small').count())throw Error(await query('.rv-wait').innerText());
    const d=await state(),row=await query('.rv-row.on').evaluate(e=>({
      ...e.dataset,value:e.querySelector('output')?.textContent}));
    const [file,line]=locations[d.operation];
    assert.equal(row.source,file);
    assert.equal(row.number,String(line));
    assert.equal(row.value,await query('.watch output').textContent());
    return d;
  };
  async function size(label,width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const measured=await bench.evaluate(b=>{
      const bounds=b.getBoundingClientRect();
      const overflow=[];
      for(const el of b.querySelectorAll('.l67-options,.l67-body,.l67-strip,.l67-tabs,.l67-data,.stage-head,.l67-status')){
        if(!el.clientWidth)continue;
        if(el.scrollWidth>el.clientWidth+2)overflow.push([el.className,el.scrollWidth,el.clientWidth]);
      }
      const intersect=[];
      for(const sel of ['.stage-head','.l67-options','.l67-body','.l67-tabs']){
        const kids=[...b.querySelector(sel).children].map(k=>k.getBoundingClientRect());
        for(let i=1;i<kids.length;i++)if(kids[i].left+1<kids[i-1].right)intersect.push(sel);
      }
      return {width:bounds.width,height:bounds.height,viewport:innerWidth,overflow,intersect};
    });
    report.sizes[label]=measured;
    await shot(label);
    assert(measured.width<=width);
    assert.deepEqual(measured.overflow,[]);
    assert.deepEqual(measured.intersect,[]);
  }
  const jump=phase=>pick('.l67-jump',phase);
  const tab=name=>click('[data-info="'+name+'"]');
  const mode=name=>click('[data-version="'+name+'"]');
  async function readSource(path,line){
    console.log('Checking source',path,line);
    await mode('raw');
    assert.equal(await query('.rv-raw select').inputValue(),path);
    assert.equal(await query('.rv-srcrow.rv-hot i').textContent(),String(line));
    const code=await query('.rv-srcrow code').evaluateAll(items=>items.map(x=>x.textContent===' '?'':x.textContent).join('\n'));
    if(path==='policy/agent.py')assert.equal(digest(code),files.src[path+'.txt']);
    assert((await query('.rv-raw a').getAttribute('href')).endsWith('/'+files.revision.policy+'/'+path+'#L'+line));
    await mode('guide');
    assert.match(await query('.rv-guide .rv-hot h4').textContent(),new RegExp('^L'+line+' '));
    await mode('trace');
  }
  const mark=async (label,criteria)=>{
    const d=await wait(criteria);
    report.cases.push({...d,label});
    await shot(label);
    console.log(label,d.operation,d.cycle,d.condition,d.verdict);
    return d;
  };
  try{
    page.setDefaultTimeout(12000);
    await page.goto(origin+'/?lang=en#libero-67kb');
    if(bad){
      await query('.l67-missing').waitFor({state:'visible'});
      const input=query('.rv-wait input[type=file]').last();
      await input.setInputFiles({name:'perception.xz',mimeType:'application/octet-stream',buffer:Buffer.alloc(files.remote.bank.bytes)});
      await page.waitForFunction(()=>document.querySelector('.l67-load')?.textContent.includes('No missing'));
      assert.equal(await query('.rv-wait input[type=file]').count(),2);
      await input.setInputFiles(resolve(policy,'policy/perception.xz'));
    }
    await mark('warm',{operation:'home',cursor:0,layout:48});
    assert.equal(await query('.table-source').inputValue(),'libero-67kb');
    assert.equal(await query('.l67-j option').count(),20);
    if(remote){assert(external.size>=18);report.sourcesLoaded=external.size}
    await click('.step');await wait({operation:'home',cursor:1});
    report.first=await canvas();
    assert.match(await query('.l67-hud').innerText(),/0\.498/);
    await jump('vision');
    await mark('match',{operation:'targets',cycle:1});
    await readSource('policy/agent.py',393);
    if(!bad&&!remote){
      await click('.l67-fine');await click('.toggle');
      await page.waitForFunction(q=>document.querySelector(q)?.dataset.operation!=='targets',registered);
      await click('.toggle');
      const pre=await state();
      await page.waitForTimeout(520);
      assert.deepEqual(await state(),pre);
      await click('.l67-fine');
      await jump('retry');
      const retry=await mark('retry',{operation:'retry',condition:'both'});
      await click('.exec-button');
      assert.match(await query('.exec-list').innerText(),/bA\.P/);
      await click('.exec-button');
      await readSource('policy/agent.py',42);
      const photo=await canvas();
      await click('.rv-prev');await wait({operation:'gate'});
      await click('.step');await wait({operation:'retry'});
      assert.equal((await state()).cursor,retry.cursor);
      assert.equal(await canvas(),photo);
      await click('.l67-eye');
      await page.waitForFunction(()=>document.querySelector('.l67-cam')?.dataset.orbit==='true');
      await page.waitForTimeout(330);
      assert.notEqual(await canvas(),photo);
      const b=await query('.l67-front').boundingBox();
      const initial=await canvas();
      await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
      await page.mouse.move(b.x+b.width/2+64,b.y+b.height/2-33,{steps:3});await page.mouse.up();
      await page.waitForTimeout(330);
      assert.notEqual(await canvas(),initial);
      await shot('orbit');
      await click('.l67-eye');
      assert.equal(await canvas(),photo);
      await jump('basket');await mark('basket',{operation:'force',force:'basket'});
      await jump('follow');await mark('follow',{operation:'shiftBasket'});
      await readSource('policy/agent.py',449);
      await tab('command');
      await size('desktop',1420,1000);await size('narrow',970,880);
      await size('phone',390,844);await size('small',320,725);
      await page.setViewportSize({width:1420,height:1000});
      await tab('score');await click('.rv-end');await mark('strict',{operation:'report',verdict:'pass'});
      await click('.reset');await wait({cursor:0,operation:'home'});
      await pick('.l67-push','basket');await wait({condition:'basket',operation:'home'});
      await click('.rv-end');await mark('basket-live',{operation:'report',verdict:'pass',condition:'basket'});
      await tab('pair');await click('.l67-pair');
      await mark('basket-frozen',{operation:'report',verdict:'fail',condition:'basket-frozen'});
      assert.match(await query('.l67-data').textContent(),/Pass.*Fail/);
      await click('.l67-input');assert.equal(report.first,await canvas());
      await click('.l67-input');assert.notEqual(report.first,await canvas());
      await pick('.l67-j','37');await wait({operation:'home',layout:'37'});
      await pick('.l67-push','item');await wait({operation:'home',condition:'item-frozen'});
      await tab('score');await click('.rv-end');
      await mark('short-push',{operation:'report',verdict:'fail',condition:'item-frozen'});
      assert.match(await query('.l67-data').innerText(),/5\.35/);
      await page.goto(origin+'/?lang=zh&cue=retry#libero-67kb');
      await mark('zh-retry',{operation:'retry',condition:'both'});
      assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
      await size('zh-phone',390,844);
      await pick('.l67-mode','demo');
      await page.waitForURL(/sight=demo/);
      await mark('zh-recording',{operation:'initDemo',layout:'recording'});
      await click('.rv-end');
      await mark('zh-verification',{operation:'verified',verdict:'verified'});
      assert.match(await query('.l67-data').innerText(),/3 位小数|完全一致/);
      await readSource('demo.py',83);
      console.log('Return to Tabletop');
      await pick('.table-source','novak101');
      await page.waitForURL(/#novak101/,{timeout:10000});
      await page.waitForFunction(()=>!new URL(location.href).searchParams.has('sight'),null,{timeout:4000});
      assert(!new URL(page.url()).searchParams.has('sight'));
    }
    if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  }catch(error){
    console.error(error.message);
    page.setDefaultTimeout(1600);
    console.error('UI failure',page.url(),await state().catch(()=>null),await query('.rv-wait').textContent({timeout:3000}).catch(()=>null));
    await shot('failure').catch(()=>{});
    throw error;
  }
});
