// Run against the integrated collection served from the docs/ directory.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=process.argv[2]||'http://127.0.0.1:4306/';
const expected=JSON.parse(await readFile(new URL('./traces.json',import.meta.url)));
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-background-networking','--disable-default-apps','--disable-extensions',
  '--disable-sync','--renderer-process-limit=1','--num-raster-threads=1','--disk-cache-size=1'
]});
try{
  const page=await browser.newPage({viewport:{width:1372,height:930},serviceWorkers:'block'});
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.setDefaultTimeout(45000);
  await page.goto(origin+'?lang=en#penlogic',{waitUntil:'domcontentloaded'});
  const $=s=>page.locator('.penlogic '+s), bench=page.locator('.penlogic');
  const attr=name=>bench.getAttribute('data-'+name);
  await page.waitForSelector('.penlogic[data-ready=true],.rv-wait small');
  if(await $('.rv-wait small').count())throw Error(await $('.rv-wait').innerText());
  const finish=async want=>{
    if(await attr('done')!=='true')await $('.rv-end').click();
    await page.waitForSelector('.penlogic[data-done=true],.rv-wait small');
    if(await $('.rv-wait small').count())throw Error(await $('.rv-wait').innerText());
    assert.equal(await attr('answer'),want);
  };
  await finish('(C)');
  await $('.reset').click();
  assert.equal(await attr('answer'),'');
  for(let i=0;i<7;i++){
    await $('.step').click();
    await page.waitForFunction(k=>Number(document.querySelector('.penlogic').dataset.cursor)===k,i);
  }
  assert.equal(await attr('line'),'98');
  assert.equal(await $('.pl-card.kite').getAttribute('data-holder'),'Bob');
  assert.equal(await attr('answer'),'');
  await page.waitForTimeout(450);
  assert.equal(await attr('cursor'),'6');
  await finish('(C)');
  await $('.exec-button').click();
  await $('.exec-list li:nth-child(6) button').click();
  assert.equal(await attr('line'),'97');
  assert.equal(await $('.pl-card.kite').getAttribute('data-holder'),'Alice');
  assert.equal(await attr('answer'),'');
  await $('[data-version=raw]').click();
  assert.equal(await $('.rv-raw .rv-hot i').innerText(),'97');
  await $('[data-version=guide]').click();
  assert.match(await $('.rv-guide .rv-hot h4').innerText(),/^L97/);
  await $('[data-version=trace]').click();
  await $('.pl-variants button').nth(1).click();await finish('Unknown');
  await $('.pl-config select').selectOption('transfer');await finish('(C)');
  for(const [task,a,b] of [['rank','(B)','(A)'],['walk','Yes','No'],['stack',') > }',') > >'],['words','(B)','(B)']]){
    await $('.pl-task').selectOption(task);await finish(a);
    await $('.pl-variants button').nth(1).click();await finish(b);
  }
  await $('.pl-config select').selectOption('manual');
  await $('.pl-variants button').nth(0).click();await finish('Unknown');
  if(!process.argv.includes('--examples-only')){
    await $('.pl-data').click();
    assert.equal(await $('.pl-table tbody tr').count(),30);
    await $('.pl-status button').click();
    await page.waitForFunction(()=>document.querySelector('.pl-status button')?.disabled===false,null,{timeout:120000});
    assert.equal(await $('.pl-status b').getAttribute('data-verified'),'true',await $('.pl-status+p').innerText());
    await $('.pl-sheet header button').click();
    console.log('All 27 file counts and the separate transfer comparison match.');
  }
  const result=await page.evaluate(async tests=>{
    const worker=new Worker(new URL('./lab/program-view/worker.js',location.href),{type:'module'});
    function ask(packet){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Worker timeout')),50000);
        worker.onmessage=({data})=>{
          clearTimeout(timer);if(data.type==='error')reject(Error(data.why));else resolve(data);
        };
        worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
        worker.postMessage(packet);
      });
    }
    function sorted(x){
      if(Array.isArray(x))return x.map(sorted);
      if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])]));
      return x;
    }
    try{
      const {info}=await ask({type:'boot',id:'penlogic'});
      const rows=[];
      for(const [seq,{key,mode}] of tests.entries()){
        const {batch}=await ask({type:'start',seq,payload:{key,mode},count:128});
        const data=new TextEncoder().encode(JSON.stringify(sorted(batch)));
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
        rows.push({key,mode,count:batch.length,sha256});
      }
      return {python:info.python,jspi:info.jspi,rows};
    }finally{worker.terminate()}
  },expected);
  assert.deepEqual(result.rows,expected);
  assert.deepEqual(failures,[]);
  console.log('Python',result.python,result.jspi?'suspended':'prefix',expected.length,'configurations',
    expected.reduce((n,v)=>n+v.count,0),'events verified');
}finally{await browser.close()}
