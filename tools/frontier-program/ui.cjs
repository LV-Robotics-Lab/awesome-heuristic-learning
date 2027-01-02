// Exercise the public gallery control paths against the pinned frontier records.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
const base=new URL(process.argv[2]||'http://127.0.0.1:8080/');
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../../docs/lab/frontier-program/',name),'utf8'));
const study=read('study.json'),bundle=read('programs.json');
const versions=['first','blind','feedback','starter'];
const root='.bench.frontier-program';

async function test(p){
  p.setDefaultTimeout(35000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const lab=p.locator(root);
  const element=s=>lab.locator(s);
  const status=async()=>lab.evaluate(b=>({...b.dataset}));
  const ready=async()=>{
    await p.waitForSelector(root+'[data-ready=true], '+root+' .rv-wait small');
    assert.equal(await element('.rv-wait small').count(),0,await element('.rv-wait').textContent());
  };
  const click=async s=>element(s).click();
  const choose=async(s,v)=>{await element(s).selectOption(String(v));await ready()};
  const finish=async()=>{if(await element('.rv-end').isEnabled())await click('.rv-end')};
  const jump=async(step,lang='en')=>{
    const url=new URL(base);
    url.hash='frontier-program';
    url.searchParams.set('frontierStep',step);
    if(lang==='zh')url.searchParams.set('lang','zh');
    await p.goto(url.href,{waitUntil:'domcontentloaded'});
    await ready();
  };
  await jump(8);
  assert.equal((await status()).line,'4');
  assert.equal(await element('.watch output').textContent(),'bonus = 16');
  assert.equal(await element('.ft-pin:visible').count(),3);
  await element('.ft-pin').nth(1).click();
  assert.equal((await status()).line,'7');
  assert.equal(await element('.ft-ranks .ft-target output').textContent(),'-27');
  const chosen=(await status()).cursor;
  await click('.exec-button');
  await click('.ft-terms summary');
  await element('.ft-terms button').nth(1).waitFor();
  await element('.exec-list li button').first().click();
  assert.equal((await status()).event,'candidates');
  await click('.rv-location');
  assert.equal(await element('.rv-raw select').inputValue(),'program.py');
  assert.equal((await element('.rv-hot i').textContent()).trim(),'146');
  await click('[data-version=trace]');
  await click('.ft-skip');
  assert(Number((await status()).cursor)>Number(chosen));
  await click('.ft-more');
  const original=study.pairs.find(x=>x.index===19);
  assert.deepEqual(await element('.ft-detail details pre').allTextContents(),
    [original.blind.message,original.feedback.message]);
  await click('.ft-close');
  assert.equal(await element('.ft-map option').count(),372);
  assert.equal(await element('.ft-pair option').count(),8);

  const checked=new Set();
  for(const pair of study.pairs){
    await choose('.ft-pair',pair.index);
    const keys=[pair.blind.first,pair.blind.second,pair.feedback.second,study.starter];
    for(let j=0;j<4;j++){
      await element('.ft-versions button').nth(j).click();
      await ready();
      await finish();
      const current=await status(),r=study.reference[keys[j]];
      assert.equal(current.version,versions[j]);
      assert.equal(current.done,'true');
      assert.equal(await element('.program-size').textContent(),Buffer.byteLength(bundle.programs[keys[j]])+' B');
      if(r.public.error){
        assert.equal(current.event,'error');
        assert(!await element('.ft-world').isVisible());
        assert.equal('dev.py: error: '+await element('.ft-block pre').textContent(),r.public.error);
      }else{
        assert.equal(current.event,'reward');
        assert(await element('.ft-world').isVisible());
        assert.equal(Number(await element('.ft-map-score').getAttribute('title')),r.episodes[0]);
      }
      checked.add(keys[j]);
    }
    console.log('Pair',pair.index,'passed');
  }
  assert.equal(checked.size,24);
  for(const panel of bundle.cases){
    const map=panel.at(-1).join('-');
    await choose('.ft-map',map);
    await finish();
    assert.equal((await status()).event,'reward');
    assert.equal(new URL(p.url()).searchParams.get('frontierMap'),map);
  }
  await p.setViewportSize({width:390,height:1024});
  await jump(20,'zh');
  assert.equal(await element('.ft-known small').textContent(),'覆盖率');
  assert.equal((await status()).event,'features');
  await click('.reset');
  await ready();
  await click('.step');
  assert.equal((await status()).event,'scan');
  await choose('.speed select','4');
  await click('.toggle');
  await p.waitForSelector(root+'[data-done=true]');
  assert.equal((await status()).move,'115');
  assert.equal((await status()).event,'reward');
  assert.deepEqual(errors,[]);
  console.log('All 32 selections and 7 map groups passed. Chinese mobile autoplay reached 115 moves.');
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,
    args:['--disable-extensions','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows',
      process.env.FLAT?'--disable-webgl':'--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1420,height:960},reducedMotion:'reduce'});
  try{await test(await context.newPage())}
  finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
