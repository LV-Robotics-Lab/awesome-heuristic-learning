const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const [base='http://127.0.0.1:4325/',folder]=process.argv.slice(2);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--num-raster-threads=1','--renderer-process-limit=2','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1390,height:950},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const bench=page.locator('.backer-go2');
    const at=selector=>bench.locator(selector);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    const shot=async name=>{
      if(folder)await bench.screenshot({path:join(folder,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.bk-time').innerText(),await at('.bk-badge').innerText(),await at('.watch').innerText());
    };
    async function visit(seed,zh=false){
      await page.goto(new URL('?backerSeed='+seed+(zh?'&lang=zh':'')+'#backer-go2',base).href,{waitUntil:'domcontentloaded'});
      await at('.listing .on').waitFor();
      assert.equal(await at('.bk-seed').inputValue(),String(seed));
      await page.waitForTimeout(100);
    }
    async function jump(line){
      await at('.bk-jump').click();
      await at('.listing .on[data-number="'+line+'"]').waitFor();
    }
    async function finish(){
      await at('.rv-end').click();
      await page.waitForFunction(()=>document.querySelector('.backer-go2').dataset.done==='true');
    }
    await visit(1000);
    await shot('start');
    await jump(389);
    await shot('kick1');
    await at('.step').click();
    await at('.listing .on[data-number="416"]').waitFor();
    await at('.rv-prev').click();
    await at('.listing .on[data-number="389"]').waitFor();
    await at('.exec-button').click();
    assert((await at('.exec-list').innerText()).includes('run_episode'));
    await at('.exec-button').click();
    await at('[data-version="raw"]').click();
    assert.equal(await at('.rv-raw select').inputValue(),'sim_arena.py');
    await at('.rv-raw select').selectOption('policies/policy_frozen.py');
    assert((await at('.rv-raw pre').innerText()).includes('def step_policy'));
    await at('[data-version="guide"]').click();
    assert((await at('.rv-guide .rv-hot').innerText()).includes('First push'));
    await at('[data-version="trace"]').click();
    await jump(395);await at('.bk-eye').selectOption('top');
    await shot('kick2');
    await finish();
    assert.equal(await at('.bk-badge').innerText(),'Pass');
    await at('.bk-eye').selectOption('course');
    await shot('finish');
    await at('.bk-score').click();
    await shot('score');
    await at('.reset').click();
    await at('.listing .on[data-number="416"]').waitFor();
    assert(await at('.bk-card').isHidden());
    await at('.bk-eye').selectOption('track');
    await at('.bk-seed').selectOption('1001');
    await finish();
    assert.equal(await at('.bk-badge').innerText(),'Miss');
    await at('.bk-score').click();
    assert((await at('.bk-miss').innerText()).includes('Side drift'));
    await shot('miss');
    await page.setViewportSize({width:375,height:900});
    await visit(2000,true);
    await jump(466);
    await shot('leg-off');
    await finish();
    await at('.bk-score').click();
    await shot('leg-score');
    await page.setViewportSize({width:320,height:910});
    await visit(1010);
    await finish();
    assert.equal(await at('.bk-badge').innerText(),'Fall');
    await at('.bk-score').click();await shot('fall');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
