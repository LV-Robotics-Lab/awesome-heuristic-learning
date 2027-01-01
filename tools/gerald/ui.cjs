// Check the public simulator without injecting any code or fixtures into the page.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const {createHash}=require('node:crypto');
const {mkdirSync}=require('node:fs');
const sha=x=>createHash('sha256').update(x).digest('hex');
const dest=process.env.SNAPSHOTS;
if(dest)mkdirSync(dest,{recursive:true});
const digest={
  masked:'f155632aa4f43c2181fee4213a69c68dba07e3df0ae23f5318dffd86c299276b',
  small:'d03ae027d15048d476ade06b8504de695555524c4c428ad58389e6e899a071e7',
  robust:'57fd5857e4c7402a7b3e6f4e1a61e76ae6b2ef0c1963bf070f0ee131ff92c79c'
};
const assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:4176/';
(async()=>{
  const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
  const errors=[];
  const p=await b.newPage({reducedMotion:'reduce',viewport:{width:1396,height:900}});
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().includes('lab/'))errors.push(r.status()+' '+r.url())});
  const ready=async(rev,id)=>{
    await p.waitForFunction(([r,i])=>document.querySelector('.bench .step:enabled')&&document.querySelector('.table-revision')?.value===r&&document.querySelector('.table-layout')?.value===i,[rev,String(id)]);
    const m=await p.evaluate(()=>{
      let $=s=>document.querySelector(s);
      return {source:$('.table-source').value,task:$('.table-task').value,rev:$('.table-revision').value,start:$('.table-layout').value,
        choices:$('.table-layout').length,seed:$('.table-layout').title,status:$('.runstate').textContent,
        size:$('.program-size').textContent,overflow:document.documentElement.scrollWidth-innerWidth,
        controls:[...$('.stage-head').querySelectorAll('select')].map(x=>Math.round(x.getBoundingClientRect().width)),blurb:$('.blurb').textContent};
    });
    console.log('ready',JSON.stringify(m));
    assert.equal(m.size,{small:'1,827 B',robust:'2,862 B',masked:'2,880 B'}[rev]);
    assert.equal(m.choices,2100);
    assert(m.overflow<=0);
    if(await p.locator('.bench').evaluate(b=>b.classList.contains('playing')))await p.click('.toggle');
    return m;
  };
  const snap=async n=>dest&&p.locator('.bench').screenshot({path:dest+'/'+n+'.png',animations:'disabled'});
  const raw=async name=>{
    await p.click('[data-version=raw]');await p.waitForSelector('.compact:visible');
    const txt=await p.locator('.compact').evaluate(e=>e.firstChild.data);
    assert.equal(sha(txt),digest[name]);
    const dl=p.locator('.compact a[download]');
    assert.equal(await dl.getAttribute('download'),name+'.py');
    const bytes=await dl.evaluate(async a=>Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
    assert.equal(sha(Buffer.from(bytes)),name==='masked'?
      'ce2e8cc9e4225e60e306e78bd40282f64a3b69e908156361d2a971b1c5a38443':name==='small'?
      'ca5ff64d1abee98a46ec3494770679274a78690bc546c7743df724a222765e29':
      '1de2167cac72ecf3bd4d90009ce6eaccdeeb5fd2b9387720eed71248c8182d23');
  };
  const finish=async(expect)=>{
    await p.click('.pool-finish');
    await p.waitForSelector(".pool-finish[hidden]",{timeout:90000,state:'attached'});
    const end=await p.evaluate(()=>Array.from(document.querySelectorAll('.measure,.watch output,.piper-camera span,.elapsed,.runstate'),el=>el.textContent.trim()));
    console.log('end',JSON.stringify(end)); assert.ok((await p.textContent('.measure')).includes((/^(Pass|Miss)$/.test(expect)?'Result':'结果')+expect));
  };
  try{
    await p.goto(url+'?lang=zh&calls=1&task=cube_turn&layout=1&revision=small#jepa1827',{waitUntil:'domcontentloaded'});
    const orig=await ready('small',1);
    await p.click('.reset');
    await raw('small');
    for(let k=0;k<5;k++){await p.click('.step');await p.waitForTimeout(75)}
    console.log('step',await p.evaluate(()=>({out:document.querySelector('.watch output').textContent,mark:Array.from(CSS.highlights.get('piper-current')||[],r=>r.toString()),camera:document.querySelector('.piper-camera').hidden})));
    await p.waitForSelector('.piper-camera:visible');
    await snap('stage-small');
    await p.click('.piper-camera');await p.waitForSelector('.piper-camera[aria-expanded=true]');await snap('stage-sensor');
    await p.click('.piper-camera');await p.click('[data-version=guide]');
    assert((await p.textContent('.guide-text')).length>100);
    await p.click('[data-version=trace]');await p.click('.toggle');await p.waitForTimeout(590);
    await p.click('.toggle');await p.waitForTimeout(100);
    const paused=await p.textContent('.elapsed');await p.waitForTimeout(160);
    assert.equal(await p.textContent('.elapsed'),paused);console.log("pause",paused);
    await finish('通过');await snap('stage-pass');
    await p.selectOption('.table-revision','robust');
    const other=await ready('robust',1);assert.equal(other.seed,orig.seed);
    await raw('robust');await finish('通过');
    await p.setViewportSize({width:390,height:844});await p.selectOption('.table-layout','plus-5');
    await ready('robust','plus-5');await p.selectOption('.table-revision','small');
    await ready('small','plus-5');await finish('未通过');await snap('stage-mobile');
    await p.selectOption('.table-revision','robust');
    await ready('robust','plus-5');await finish('通过');
    await p.selectOption('.table-task','jepa_perturbation');
    await p.waitForFunction(()=>document.querySelector('.table-layout')?.value.startsWith('plus-')&&document.querySelector('.table-task')?.value==='jepa_perturbation'&&document.querySelector('.step:enabled'));
    console.log('layout swap',p.url());
    await p.goto(url+'?lang=en&calls=1&layout=757&revision=robust#jepa1827',{waitUntil:'domcontentloaded'});
    await ready('robust','757'); await p.setViewportSize({width:320,height:690});await finish('Pass');await snap('stage-en');
    assert((await p.textContent('.blurb')).includes('recorded a miss'));
    await p.click('.reset');
    await p.waitForFunction(()=>!document.querySelector('.blurb').textContent.includes('recorded a miss'));
    assert(!(await p.textContent('.blurb')).includes('recorded a miss'));
    await p.goto(url+'?lang=en&task=airpods_insertion&arm=white&layout=first-2&revision=robust#jepa1827',{waitUntil:'domcontentloaded'});
    for(const rev of ['robust','masked']){
      if(rev==='masked')await p.selectOption('.table-revision',rev);
      const r=await ready(rev,'first-2');
      assert.equal(r.task,'airpods_insertion');
      assert.equal(await p.inputValue('.table-arm'),'white');
      await raw(rev);
      await finish(rev==='robust'?'Miss':'Pass');
      await p.click('.grip-inspect');
      const dialog=p.locator('.grip-detail[open]');
      assert((await dialog.innerText()).includes(rev==='robust'?'R > 120':'O0 & (R > 120)'));
      assert.equal(await dialog.locator('canvas').count(),2);
      assert(await dialog.evaluate(e=>e.scrollWidth===e.clientWidth));
      await p.keyboard.press('Escape');
      await p.click('.reset');
      await p.waitForSelector('.grip-inspect[hidden]',{state:'attached'});
    }
    await p.selectOption('.table-arm','original');
    await ready('masked','first-2');
    assert.equal(await p.inputValue('.table-arm'),'original');
    await finish('Pass');
    console.log('errors',errors);assert(!errors.length);
  }catch(e){
    console.log('errors',errors,await p.evaluate(()=>[location.href,document.querySelector('.runstate')?.textContent,document.querySelector('.lab-loading')?.textContent,document.querySelector('.blurb')?.textContent,document.querySelector('.table-source')?.value]));
    if(dest)await p.screenshot({path:dest+'/ui-failure.png'});
    console.log(e.message.slice(0,500),e.stack?.split('\n').slice(-3));process.exitCode=2;
  }finally{await p.close().catch(()=>{});await b.close();process.exit(process.exitCode||0)}
})();
