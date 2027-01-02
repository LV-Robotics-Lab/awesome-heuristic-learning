const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');
const {cases}=require('./verified.json');

(async()=>{
  const [base='http://127.0.0.1:4325/',dir]=process.argv.slice(2);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage({viewport:{width:1390,height:960},reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,300))});
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    const box=page.locator('.tiny-vad-hl');
    const at=s=>box.locator(s);
    const ready=async()=>page.waitForSelector('.tiny-vad-hl[data-ready=true]');
    const shot=async name=>{
      assert((await at('.tv-band').first().boundingBox()).height>24);
      assert((await at('.tv-axis').first().boundingBox()).height>2);
      if(dir)await box.screenshot({path:join(dir,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.rv-count').innerText(),await at('.watch').innerText());
    };
    async function visit(params){
      await page.goto(new URL('?'+params+'#tiny-vad-hl',base).href,{waitUntil:'domcontentloaded'});
      await ready();
    }
    await visit('vadClip=pair');
    assert.equal(await at('.rv-count').innerText(),'1 / 62');
    await at('.tv-diff').click();
    assert.equal(await box.getAttribute('data-frame'),'13');
    assert.deepEqual(await at('.tv-verdict').allTextContents(),['No speech','Speech']);
    await shot('pair');
    await at('.exec-button').click();
    assert.equal(await at('.exec-list li').count(),84);
    await at('.exec-list li button').nth(18).click();
    await shot('band');
    assert.equal(await box.getAttribute('data-cursor'),'18');
    await at('.step').click();
    assert.equal(await box.getAttribute('data-cursor'),'19');
    await at('[data-side=B]').last().click();
    assert.equal(await at('.program-size').innerText(),'B · 434 B');
    await at('[data-version=raw]').click();
    assert((await at('.rv-raw pre').innerText()).includes('13.4'));
    await at('.rv-raw select').selectOption('0');
    assert((await at('.rv-raw pre').innerText()).includes('36.9'));
    await at('[data-version=guide]').click();
    await shot('guide');
    await at('[data-version=trace]').click();
    for(const side of ['-1','0','1']){
      await at('[data-voice="'+side+'"]').click();
      await at('.tv-listen').click();
      await page.waitForFunction(()=>+document.querySelector('.tiny-vad-hl.playing')?.dataset.frame>=5);
      await at('.tv-listen').click();
      assert.equal(await at('.runstate').innerText(),'Paused');
    }
    await at('.rv-end').click();
    assert.equal(await box.getAttribute('data-done'),'true');
    await at('.reset').click();
    assert.equal(await box.getAttribute('data-cursor'),'0');
    await at('.step').click();assert.equal(await box.getAttribute('data-cursor'),'1');
    for(const c of cases){
      await at('.tv-clip').selectOption(c.id);await ready();
      assert.equal(await at('.rv-count').innerText(),'1 / '+c.frames);
      assert.equal(await at('.tv-diff').isDisabled(),!c.disagreement);
    }
    await at('input[type=file]').setInputFiles(join(__dirname,'../../docs/lab/commands/yes.wav'));
    await page.waitForFunction(()=>document.querySelector('.tiny-vad-hl .tv-clip').value==='local');
    await ready();
    assert.equal(await at('.rv-count').innerText(),'1 / 33');
    await at('input[type=file]').setInputFiles({name:'short.wav',mimeType:'audio/wav',buffer:Buffer.from('test')});
    await at('.tv-alert').waitFor();
    await page.setViewportSize({width:375,height:820});
    await visit('lang=zh&vadClip=yes-miss');
    await at('.tv-diff').click();
    await at('.tv-card[data-side=B]').click();
    await shot('zh');
    await page.setViewportSize({width:320,height:780});
    await at('.rv-end').click();await shot('phone');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await visit('vadClip=up');
    await page.waitForSelector('.tiny-vad-hl[data-done=true]');
    await shot('autoplay');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
