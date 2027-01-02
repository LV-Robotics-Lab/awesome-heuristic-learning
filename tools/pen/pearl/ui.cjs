const {chromium}=require('playwright');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const [out,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const sources=join(__dirname,'../../../docs/lab/pen/pearl');
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
  try{
    const errors=[];
    for(const [lang,width] of [['en',1368],['zh',375],['en',320]]){
      const t=(a,b)=>lang==='en'?a:b;
      const page=await browser.newPage({viewport:{width,height:width>700?888:987},reducedMotion:'reduce'});
      page.setDefaultTimeout(20000);
      page.on('pageerror',e=>errors.push(String(e)));
      const q=s=>page.locator('.bench '+s).first(),press=s=>q(s).click();
      const tab=name=>page.getByRole('button',{name,exact:true}).first().click();
      const wait=async tick=>page.waitForFunction(t=>+document.querySelector('.stage')?.dataset.phTick===t,tick);
      const capture=key=>page.locator('.bench').screenshot({path:join(out,key+width+'.png')});
      const choose=async(key,value)=>{
        const prior=await q('.stage').elementHandle();
        await q('.ph-'+key+' select').selectOption(value);
        await page.waitForFunction(el=>!el.isConnected,prior);
        await q('.step:enabled').waitFor();
      };
      await page.goto(base+'?'+(lang==='zh'?'lang=zh&':'')+'grip=pearl-wide&seed=73103011#pen');
      await q('.step:enabled').waitFor();
      assert.equal(await q('.ph-drop select').inputValue(),'73103011');
      assert.equal(await q('.program-size').innerText(),'60,041 B');
      await press('.step');await press('.step');
      await page.waitForFunction(()=>document.querySelector('.listing .on')?.innerText.includes('atanh'));
      await press('.exec-button');
      assert.match(await page.locator('.bench').innerText(),/phase/);
      await press('.exec-button');
      await press('.toggle');
      await page.waitForFunction(()=>+document.querySelector('.stage').dataset.phTick>=132);
      await press('.toggle');
      assert.equal(await q('.stage').getAttribute('data-ph-phase'),'loop');
      const check=await page.evaluate(()=>{
        const q=s=>document.querySelector('.bench '+s),bar=q('.ph-bar').getBoundingClientRect();
        const overlapping=s=>{
          const r=q(s).getBoundingClientRect();
          return r.left<bar.right&&r.right>bar.left&&r.top<bar.bottom&&r.bottom>bar.top;
        };
        const h=q('.ph-controls');
        return {symbols:document.querySelectorAll('.ph-bar i').length,overlap:overlapping('.pool-finish'),foot:bar.bottom-q('.viewport').getBoundingClientRect().bottom,
          excess:Math.max(h.scrollWidth-h.clientWidth,document.documentElement.scrollWidth-innerWidth)};
      });
      console.log(lang,width,check);
      await capture('motion');
      assert.equal(check.symbols,22);assert(!check.overlap&&check.foot<=1&&check.excess<=1);
      await tab(t('Explain','讲解'));
      assert.equal(await page.locator('.ph-joints code').count(),22);
      await capture('angles');
      await tab(t('Original','原始代码'));
      for(const name of ['policy.py','demo_phi.json','demo_phi.py','eval.py']){
        await q('.ph-strip select').selectOption({label:name});
        assert.equal(await q('.ph-text').textContent(),readFileSync(join(sources,name+(name.endsWith('py')?'.txt':'')),'utf8'));
      }
      await tab(t('Live trace','逐行执行'));
      await press('.pool-finish');
      await wait(3000);
      const text=await q('.stage').innerText();
      assert.match(text,/30\.74/);
      assert.match(text,/Pass|通过/);
      await capture('pass');
      await press('.reset');await wait(0);
      await choose('arm','base');
      assert.equal(await q('.program-size').innerText(),'365 B');
      await press('.pool-finish');await wait(3000);
      assert.match(await q('.stage').innerText(),/Floor|落地/);
      await press('.reset');await wait(0);
      await choose('drop','73103012');await choose('arm','box');
      assert.equal(await q('.stage').getAttribute('data-ph-seed'),'73103012');
      await choose('src','self');await choose('size','thin');
      assert.equal(await q('.ph-src select').inputValue(),'self');
      assert.equal(await q('.ph-arm select').inputValue(),'box');
      assert.match(page.url(),/grip=pearl-self-box/);
      await choose('arm','base');
      assert.equal(await q('.ph-drop select').inputValue(),'73103012');
      await q('.pen-grip select').selectOption('standard');
      await q('.measured').waitFor();
      assert(!page.url().includes('73103012'));
      await page.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
