// Drive exactly the worker shipped by the gallery. Replay each recorded
// arithmetic expression independently in JS, preserving evaluation order.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4295/');
const browser=await chromium.launch({
  ...(process.env.HP_BROWSER?{channel:process.env.HP_BROWSER}:{}),headless:true
});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('lab/battery53/cells.json',base).href);
  const check=await page.evaluate(async()=>{
    const worker=new Worker('./worker.js',{type:'module'});
    let token=0;
    async function read(request){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Worker timeout')),90000);
        worker.onerror=e=>{clearTimeout(timer);reject(new Error(e.message))};
        worker.onmessage=({data:m})=>{
          clearTimeout(timer);
          if(m.type==='error'||m.token!==token)reject(new Error(m.text||'Worker token mismatch'));
          else resolve(m);
        };
        worker.postMessage({...request,token});
      });
    }
    const result=[],groups={};
    let instructions=0;
    for(const g of ['test','later','hust']){
      const {stats,formula}=await read({type:'open',group:g,token:++token});
      if(formula!=='f=lambda t,q,s:.792+1.56*q+t*(345-.135*t+.186*s)*1e-6')throw Error('Wrong formula');
      let n=0,netWins=0,total=0;
      for(const c of stats.cells){
        const first=await read({type:'open',group:g,cell:c.id,token:++token});
        if(first.cell!==c.id)throw Error(c.id);
        let sum=0,pinn=0,prev=-1;
        for(let k=0;k<c.n;k+=96){
          const {rows}=await read({type:'rows',from:k,count:96});
          if(rows.length!==Math.min(96,c.n-k))throw Error('Missing row');
          for(const [j,r]of rows.entries()){
            const {t,q,s,ops,estimate,capacity,actual}=r;
            const expected=.792+1.56*q+t*(345-.135*t+.186*s)*1e-6;
            if(r.index!==k+j||r.row<=prev||actual!==capacity/1.1||expected!==estimate||ops.length!==9)throw Error(c.id+' · '+r.row);
            prev=r.row;
            const parts={t,q,s};
            for(const [i,[op,a,b,l,h,x,y,z]]of ops.entries()){
              if(l!=null&&parts[l]!==x||h!=null&&parts[h]!==y)throw Error('Bad operand');
              const value=op==='mul'?x*y:op==='add'?x+y:op==='sub'?x-y:NaN;
              if(z!==value||!(a>=15&&a<b&&b<=53)||!formula.slice(a,b).includes({mul:'*',add:'+',sub:'-'}[op]))throw Error('Bad instruction');
              parts[i]=z;instructions++;
            }
            if(parts[8]!==estimate)throw Error('Wrong return');
            sum+=100*Math.abs(expected/actual-1);
            if(g==='test'){
              if(r.trials.length!==10)throw Error('Missing PINN run');
              for(const prediction of r.trials)pinn+=10*Math.abs(prediction/Math.fround(actual)-1);
            }
          }
        }
        const error=sum/c.n,ref=g==='test'?pinn/c.n:null;
        if(Math.abs(c.error-error)>1e-10||Math.abs(c.baseline-ref)>1e-10)throw Error('Bad mean');
        if(ref!==null&&error>ref)netWins++;
        result.push([g,c.id,c.n,error,ref]);total+=sum;n+=c.n;
      }
      groups[g]={rows:n,error:total/n,netWins};
      if(n!==stats.n||Math.abs(stats.error-total/n)>1e-10)throw Error('Missing rows');
    }
    worker.terminate();
    return {result,instructions,groups};
  });
  const csv=readFileSync(new URL('./cells.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
  assert.equal(check.result.length,csv.length);
  for(const [i,r]of check.result.entries()){
    const [g,id,n,err,ref]=csv[i].split(',');
    assert.deepEqual(r.slice(0,3),[g,id,Number(n)]);
    assert.ok(Math.abs(r[3]-Number(err))<1e-10);
    if(ref)assert.ok(Math.abs(r[4]-Number(ref))<1e-10);
    else assert.equal(r[4],null);
  }
  assert.deepEqual(Object.values(check.groups).map(x=>x.rows),[14170,29119,144366]);
  assert.equal(check.groups.test.netWins,3);
  assert.equal(check.instructions,9*(14170+29119+144366));
  console.log(browser.version(),check.groups,check.instructions,'traced operations');
  page.setDefaultTimeout(60000);
  const q=s=>page.locator(s);
  const click=s=>q(s).click();
  const ready=()=>q('.battery53[data-ready=true]').waitFor();
  const get=k=>q('.battery53').getAttribute('data-'+k);
  await page.goto(new URL('?sampleSet=test&cell=2018-04-12_battery-30&reading=768#battery53',base).href);
  await ready();
  assert.equal(await get('index'),'767');
  for(let i=0;i<=10;i++){
    if(i)await click('.battery53 .step');
    assert.equal(Number(await get('op')),i);
    assert.equal((await get('prediction'))!=='',i>=9);
    assert.equal((await get('measured'))!=='',i===10);
    assert.equal(await q('.bc-line.active').count(),1);
  }
  assert.equal(await get('done'),'true');
  await click('.bc-deviation');
  assert.equal(await q('.bc-runs > div').count(),13);
  await page.keyboard.press('Escape');
  assert.equal(await q('.bc-sheet').isVisible(),false);
  await click('.bc-form button');
  assert.equal(await q('.bc-calls button:enabled').count(),11);
  await click('.bc-calls button:nth-of-type(5)');
  assert.equal(await get('op'),'4');
  await click('.bc-results');await click('.bc-filter');
  assert.equal(await q('.bc-result-list button').count(),3);
  await click('.bc-caption button');
  await click('.battery53 .rv-end');
  await page.waitForSelector('.battery53[data-done=true]');
  for(const width of [1440,1024,835,775,390,320]){
    await page.setViewportSize({width,height:970});
    await page.waitForTimeout(110);
    const layout=await page.evaluate(()=>{
      const box=document.querySelector('.battery53'),art=box.querySelector('.bc-art svg').getBoundingClientRect();
      return {pixels:art.width,overflow:box.scrollWidth-box.clientWidth};
    });
    assert.ok(layout.pixels>=78&&layout.overflow<=1,JSON.stringify(layout));
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(new URL('?lang=zh&sampleSet=hust#battery53',base).href);
  await ready();
  await page.waitForSelector('.battery53[data-set=hust][data-op="10"]');
  await page.waitForFunction(()=>Number(document.querySelector('.battery53').dataset.index)>1);
  await click('.battery53 .toggle');
  assert.equal(await get('playing'),'false');
  await q('.bc-set').selectOption('later');
  await ready();
  assert.equal(await get('set'),'later');
  await click('.battery53 .rv-end');
  await page.waitForSelector('.battery53[data-done=true]');
  assert.deepEqual(errors,[]);
  console.log('Trace, scores, cohort selection, playback, and responsive layouts passed');
}finally{
  await browser.close();
}
