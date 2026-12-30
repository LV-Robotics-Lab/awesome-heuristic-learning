// Test the real worker, synchronized sensor and source views at desktop and phone widths.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:8080/',folder]=process.argv.slice(2);
if(folder)mkdirSync(folder,{recursive:true});
const channel=process.env.HP_BROWSER||'chrome';
const browser=await chromium.launch({channel,args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const NativeWorker=Worker;
    window.Worker=class extends NativeWorker{
      constructor(...options){
        super(...options);
        this.addEventListener('message',({data})=>{
          if(data?.error)window.failure=data.error;
          if(!data?.letters)return;
          if(data.start){window.starts=(window.starts||0)+1;window.originFrame=data}
          if(data.letters.pixels)window.head=data.letters.pixels;
          window.current=data;
        });
      }
    };
  });
  const bench=page.locator('.bench.letters1746'),q=s=>bench.locator(s),click=s=>q(s).click();
  const wait=async fn=>{
    await page.waitForFunction('window.failure || (window.current && ('+fn+')(window.current))');
    const failure=await page.evaluate(()=>window.failure);
    if(failure)throw Error(failure);
    if(!(await page.evaluate(()=>current.done)))await q('.step:enabled').waitFor();
  };
  const snap=async tag=>{if(folder)await bench.screenshot({path:join(folder,tag+'.png')})};
  async function fit(tag,width){
    await page.setViewportSize({width,height:920});
    await page.waitForTimeout(100);
    const result=await bench.evaluate(el=>{
      const list=el.querySelectorAll('.stage-head select,.stage-head .elapsed,.pool-finish,.home,.letters-tools>*,.piper-camera,.measure>span');
      const rects=Array.from(list).filter(b=>getComputedStyle(b).visibility!=='hidden')
        .map(b=>[b.className||b.textContent,b.getBoundingClientRect()]).filter(([,r])=>r.width);
      const wrong=[];
      for(const [i,[name,a]] of rects.entries()){
        if(a.left<-1||a.right>innerWidth+1)wrong.push(name+' out of view');
        for(const [other,b] of rects.slice(i+1)){
          if(Math.min(a.right,b.right)>1+Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>1+Math.max(a.top,b.top))
            wrong.push(name+' x '+other);
        }
      }
      if(document.body.scrollWidth>innerWidth)wrong.push('page clipped');
      return wrong;
    });
    await snap(tag+'-'+width);
    assert.deepEqual(result,[],tag+' '+width+' '+result.join(' / '));
  }
  async function marked(){
    return page.evaluate(()=>Array.from(CSS.highlights.get('piper-current')||[]).map(r=>r.toString()).join(''));
  }
  async function line(){
    const {index,shown,current,display,clock}=await bench.evaluate(b=>({
      index:window.current.line+1,shown:Number(b.querySelector('.listing .on b')?.textContent),
      current:window.current.values[window.current.line],display:b.querySelector('.watch output').textContent,
      clock:b.querySelector('.elapsed').textContent===window.current.time
    }));
    assert.equal(shown,index);assert.equal(current,display);assert(clock);
  }
  for(const lang of ['en','zh']){
    const width=lang==='en'?1440:320;
    await page.setViewportSize({width,height:920});
    await page.goto(base+'?lang='+lang+'&task=stack&layout=3640001#letters1746',{waitUntil:'domcontentloaded'});
    await wait(s=>s.start);
    assert.equal(await q('.table-source').inputValue(),'letters1746');
    assert.equal(await q('.table-task option').count(),10);
    assert.equal(await q('.table-layout option').count(),80);
    assert.equal(await q('.table-revision').inputValue(),'lines');
    assert.equal(await q('.program-size').innerText(),'1,746 B');
    await fit(lang+'-home',width);
    for(let i=1;i<=12;i++){
      await click('.step');
      await page.waitForFunction(i=>window.current.trace.ops.length===i,i);
      await line();
    }
    assert.equal((await q('.listing .on code:not(.current)').textContent()).trim(),'c -= E(a) * L[i][0]');
    assert.equal(await q('.elapsed').textContent(),'0.00 s');
    assert(await page.evaluate(()=>current.pos.every((x,i)=>x===originFrame.pos[i])));
    await click('.exec-button');
    assert.match(await q('.exec-list').textContent(),/Policy\.__call__\s*›\s*E\s*›\s*np\.exp/);
    await click('.exec-button');
    await click('button[data-version=raw]');
    const raw=await q('.compact').evaluate(el=>el.firstChild.data);
    assert.equal(createHash('sha256').update(raw).digest('hex'),'d12983aaeddeee16659847ea712a4d052328927cf859b582203388395a7d4dec');
    assert.equal(await marked(),'c-=E(a)*L[i][0]');
    assert.equal(await q('.watch output').textContent(),'policy.py · L13');
    await snap(lang+'-source');
    await click('.step');await wait(s=>s.letters.stage===37);
    assert.equal(await marked(),'o+=[c]');
    await click('button[data-version=trace]');
    await click('.letters-jump');await wait(s=>s.checkpoint);
    await line();
    assert.equal(await q('.elapsed').textContent(),'1.68 s');
    assert.match(await q('.letters-tools span.hot').innerText(),/#28 P/);
    assert.match(await q('.piper-camera').textContent(),/0\.96 s/);
    assert(await page.evaluate(()=>current.pos.some((x,i)=>x!==originFrame.pos[i])));
    assert(await q('.piper-camera canvas').evaluate(canvas=>{
      const data=canvas.getContext('2d').getImageData(0,0,224,224).data;
      let i=0;
      return data.every((x,k)=>k%4===3||x===window.head[i++])&&i===window.head.length&&new Set(window.head).size>75;
    }));
    await click('.letters-info');
    const dialog=page.locator('.letters-inspect[open]');
    const compact=await dialog.innerText();
    assert.match(compact,/28 \/ 800/);assert.match(compact,/70\.00/);assert.match(compact,/#28/);
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(folder)await dialog.screenshot({path:join(folder,lang+'-values.png')});
    await page.keyboard.press('Escape');
    for(const target of [1440,834,390,320]){
      await fit(lang+'-fault',target);await click('.piper-camera');
      await fit(lang+'-rgb',target);await click('.piper-camera');
    }
    await page.setViewportSize({width,height:920});
    await click('.step');await wait(s=>s.letters.stage==='send');
    assert.equal(await q('.elapsed').textContent(),'1.68 s');
    await click('.step');await wait(s=>s.letters.cycles===29);
    assert.equal(await q('.elapsed').textContent(),'1.74 s');
    await click('.toggle');await wait(s=>s.letters.cycles>32);
    await click('.toggle');await page.waitForTimeout(150);
    const pause=await page.evaluate(()=>[current.time,current.line,...current.pos]);
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(()=>[current.time,current.line,...current.pos]),pause);
    await line();
    await click('.pool-finish');await wait(s=>s.done);
    const [steps,events,strict,precise]=await page.evaluate(()=>{
      const s=current.letters;return [s.cycles,s.hooks.map(a=>a[0]),s.result.strict,s.result.precise];
    });
    assert.equal(steps,800);assert.equal(events.length,5);assert.equal(strict,1);assert.equal(precise,1);
    await line();
    assert.match(await q('.measure').innerText(),/4\/4/);
    await fit(lang+'-end',width);
    await click('.letters-info');
    assert.equal(await dialog.locator('table:last-of-type tbody tr').count(),5);
    await page.keyboard.press('Escape');
    await click('.reset');await wait(s=>s.reset&&!s.start);
    assert.equal(await q('.elapsed').textContent(),'0.00 s');
    assert(await page.evaluate(()=>current.letters.hooks.length===0&&current.pos.every((x,i)=>x===originFrame.pos[i])));
    console.log(lang,'stack',events.join(','),strict,precise);
  }
  async function choose(field,value){
    const prev=await page.evaluate(()=>window.starts);
    await q('.table-'+field).selectOption(value);
    await page.waitForFunction(n=>window.starts>n||window.failure,prev);
    await wait(s=>s.start);
    assert.equal(await q('.table-'+field).inputValue(),value);
  }
  await choose('revision','plain');
  await choose('layout','3640007');
  await click('.step');await wait(s=>s.letters.stage==='image');
  await click('.step');await wait(s=>s.letters.stage===75);
  assert.equal((await page.evaluate(()=>current.letters.plan.length)),16);
  await click('button[data-version=raw]');
  assert.equal(await marked(),"return R.reshape(16,14).astype('f')");
  await click('button[data-version=trace]');
  await click('.pool-finish');await wait(s=>s.done);
  const miss=await page.evaluate(()=>current.letters.result);
  assert.equal(miss.seed,3640007);assert.equal(miss.mode,'stack');assert.equal(miss.strict,0);assert.equal(miss.precise,0);
  await fit('zh-miss',320);
  await choose('task','normal');
  assert(await q('.letters-jump').isHidden());
  assert.deepEqual(errors,[]);
  console.log('plain',miss.seed,miss.mode,miss.strict,miss.precise);
}finally{await browser.close()}
