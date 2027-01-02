/** Exercise the public controls. No scene state or program inputs are injected. */
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,out='screens',only='all']=process.argv.slice(2);
if(!base)throw Error('node ui.mjs BASE [screens] [desktop|mobile]');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({...(process.env.HP_BROWSER?{channel:process.env.HP_BROWSER}:{}),
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const faults=[];
async function check(mobile){
  const name=mobile?'mobile':'desktop';
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:960},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  page.setDefaultTimeout(25_000);
  page.on('pageerror',e=>{console.error(e);faults.push(e.message)});
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))console.warn(r.status(),r.url())});
  const root='.rulf-go2',b=page.locator(root),$=s=>b.locator(s),get=s=>$(s).innerText(),read=k=>b.getAttribute('data-'+k);
  const shot=async tag=>{
    await b.screenshot({path:resolve(out,'rulf-'+name+'-'+tag+'.png')});
    const size=await b.evaluate(el=>{
      const area=el.querySelector('.rf-world');
      const sel=['.stage-head','.rf-read','.rf-top','.rf-bottom','.rf-hud','.rf-panel','.rf-tune','.rf-buttons','.rf-pair'];
      const over=sel.filter(s=>[...el.querySelectorAll(s)].some(e=>e.clientWidth>0&&e.clientWidth+1<e.scrollWidth));
      return {screenWidth:window.innerWidth,width:el.clientWidth,height:el.clientHeight,canvas:[area.clientWidth,area.clientHeight],over};
    });
    console.log(name,tag,JSON.stringify(size));
    assert(size.width<=size.screenWidth+1&&size.canvas[0]>200&&size.canvas[1]>185);
  };
  const jump=async key=>{
    await $('[data-jump="'+key+'"]').click();
    await page.waitForFunction(s=>!document.querySelector(s).classList.contains('playing'),root);
    assert.equal(await read('mode'),'trace');
    console.log(name,key,await get('.rf-time'),await get('.watch output'),await get('.exec-path'));
  };
  const row=()=>Number(new URL(page.url()).searchParams.get('rulfRow'));
  const checkTravel=async(mm,ok)=>{
    if(await read('done')!=='true')await $('.rv-end').click();
    await page.waitForSelector(root+'[data-done=true]');
    const travel=await get('.rf-travel strong'),state=await $('.rf-judge').getAttribute('data-ok');
    console.log(name,'finish',new URL(page.url()).search,travel,state,await get('.rf-choose strong'));
    assert.equal(travel,mm+' mm');assert.equal(state,String(ok));
    assert.equal(await get('.rf-time'),'6.500 s');
    assert.equal(await $('.rv-row.on').getAttribute('data-number'),'229');
  };
  const select=(k,v)=>$('.rf-'+k).selectOption(v);
  try{
    const q=mobile?'?lang=zh&walk=rulf&rulfTrial=C&rulfMode=later#go2':'?walk=rulf#go2';
    await page.goto(new URL(q,base).href,{waitUntil:'domcontentloaded'});
    await page.waitForSelector(root+'[data-ready=true]',{timeout:60_000});
    assert.equal(await $('.walking-picker').inputValue(),'rulf');
    assert.equal(await $('.rf-world').getAttribute('data-engine'),'webgl2');
    assert.equal(await $('.rf-trial option').count(),8);
    assert.equal(await $('.rf-mode option').count(),7);
    await page.waitForFunction(s=>Number(document.querySelector(s).dataset.cursor)>0,root);
    if(mobile){
      assert.equal(await $('.rf-trial').inputValue(),'C');assert.equal(await $('.rf-mode').inputValue(),'later');
      await jump('first');assert.match(await get('.rf-effect'),/ N$/);
      await shot('force');
      await checkTravel(681,false);await shot('later');
      await $('.rf-judge').click();
      assert.match(await get('.rf-panel'),/243/);assert.match(await get('.rf-panel'),/200/);
      await shot('score');await $('.rf-close').click();
      await select('trial','flat');assert.equal(row(),2176);
      await checkTravel(938,true);await shot('flat');
      await $('[data-push="1"]').click();assert.equal(row(),2177);
      await jump('second');await shot('paired');
      await checkTravel(869,true);
      await page.setViewportSize({width:320,height:760});await shot('narrow');
    }else{
      assert.equal(await $('.rf-trial').inputValue(),'A');
      await jump('first');assert.match(await get('.rf-effect'),/ N$/);
      await shot('force');
      await jump('decision');assert.match(await get('.rf-delta strong'),/536/);
      assert.equal(await get('.rf-time'),'3.132 s');
      assert.equal(await get('.rv-location'),'L65');
      await shot('cut');
      const cur=Number(await read('cursor'));
      await $('.step').click();assert.equal(Number(await read('cursor')),cur+1);
      assert.match(await get('.rf-choose strong'),/lift/);
      assert.equal(await get('.rv-location'),'L96');
      await $('.rv-prev').click();assert.equal(Number(await read('cursor')),cur);
      await $('.rv-location').click();
      assert.equal(await read('mode'),'raw');
      assert.match(await $('.rv-rawbar a').getAttribute('href'),/decision\.py#L65$/);
      assert.equal(await get('.rv-raw .rv-hot i'),'65');
      assert.equal((await get('.rv-raw .rv-hot code')).trim(),(await get('.rv-row.on code')).trim());
      await shot('source');
      await $('[data-version=guide]').click();assert.match(await get('.rv-guide .rv-hot'),/32 ms/);
      await $('[data-version=trace]').click();
      await $('.exec-button').click();assert(await $('.exec-list ol button').count()>1);
      await shot('calls');
      await $('.exec-list ol button').first().click();
      assert(Number(await read('cursor'))<cur);
      if(await $('.exec-list').isVisible())await $('.exec-button').click();
      await jump('second');assert.match(await get('.rf-effect'),/ N$/);
      await select('view','above');await shot('above');
      await select('view','side');await shot('side');
      await select('view','follow');await $('.rf-center').click();
      await checkTravel(795,true);await shot('pass');
      await $('.rf-about').click();assert.match(await get('.rf-panel'),/420 mm/);await shot('setup');
      await page.keyboard.press('Escape');assert(!(await $('.rf-panel').isVisible()));
      await $('.rf-delta').click();assert.match(await get('.rf-panel'),/536/);await shot('sensors');
      await $('.rf-close').click();await $('.rf-judge').click();assert.match(await get('.rf-panel'),/795/);
      await shot('score');await $('.rf-close').click();
      await $('[data-cut="535"]').click();await checkTravel(521,false);
      await $('[data-cut="546"]').click();await select('trial','B');
      await checkTravel(760,true);assert.match(await get('.rf-delta strong'),/555/);
      await $('[data-cut="556"]').click();await checkTravel(505,false);
      await select('mode','keep');await checkTravel(760,true);
      await select('mode','3');await checkTravel(505,false);
      await select('trial','C');await select('mode','later');await checkTravel(681,false);await shot('late');
      await $('.rf-restore').click();await $('[data-cut="546"]').click();await checkTravel(467,false);
      await select('trial','s45');assert.equal(row(),2281);
      assert.equal(await $('.rf-mode option').count(),3);assert.equal(await $('.rf-pair-index option').count(),64);
      await jump('decision');await shot('archive');
      await checkTravel(958,true);
      await $('[data-push="0"]').click();assert.equal(row(),2280);await checkTravel(949,true);
      await $('[data-push="1"]').click();assert.equal(row(),2281);await select('mode','V20');await checkTravel(959,true);
      await select('trial','target');assert.equal(await $('.rf-pair-index option').count(),1024);
      await select('pair-index','396');assert.equal(row(),397);
      await select('mode','raw');await checkTravel(775,false);await shot('target');
      await $('.reset').click();
      await page.waitForFunction(s=>document.querySelector(s).dataset.done==='false',root);
      await $('.step').click();await $('.toggle').click();
      await page.waitForFunction(s=>Number(document.querySelector(s).dataset.cursor)>20,root);
      await $('.toggle').click();assert.equal(await read('done'),'false');
      await $('.walking-picker').selectOption('hits');
      await page.waitForFunction(()=>new URL(location.href).searchParams.get('walk')==='hits');
      assert(!page.url().includes('rulf'));
    }
  }catch(e){
    console.error('UI failure',page.url(),await b.first().innerText({timeout:700}).then(s=>s.slice(0,510)).catch(()=>'-'));
    await page.screenshot({path:resolve(out,'rulf-'+name+'-error.png')});throw e;
  }finally{await page.close()}
}
try{
  if(only!=='mobile')await check(false);
  if(only!=='desktop')await check(true);
  assert.deepEqual(faults,[]);
  console.log('Rulf UI checks passed');
}finally{await browser.close()}
