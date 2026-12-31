// Exercise the real gallery, including changes of hand, live controls and probes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]??'http://127.0.0.1:4292/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1360,height:960}});
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s);
  const ready=()=>q('.orbit-data:enabled').waitFor();
  const end=async re=>{
    await ready();
    await q('.pool-finish:visible').click();
    await q('.orbit-alert').filter({hasText:re}).waitFor();
    console.log(p.url().split('/').pop(),await q('.elapsed').innerText(),await q('.orbit-alert').innerText());
  };
  async function measure(){
    for(const width of [320,360,390,650,860,990,1024,1140,1360]){
      await p.setViewportSize({width,height:900});
      const overflow=await p.evaluate(()=>{
        const stage=document.querySelector('.stage').getBoundingClientRect();
        const controls=Array.from(document.querySelectorAll('.stage-head strong,.elapsed,.hand-modes,.orbit-select label,.orbit-balls,.orbit-data,.orbit-alert,.pool-finish,.stage .recenter'))
          .map(e=>[e.className||e.tagName,e.getBoundingClientRect()]).filter(([,r])=>r.width>0);
        const hits=[];
        for(const [i,[a,r]] of controls.entries()){
          if(r.left<stage.left-1||r.right>stage.right+1)hits.push(a);
          for(const [b,s] of controls.slice(i+1))
            if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+1&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+1)hits.push([a,b]);
        }
        return hits;
      });
      assert.deepEqual(overflow,[],String(width)+' '+JSON.stringify(overflow));
    }
  }
  await p.goto(base+'#dex5s-pair',{waitUntil:'domcontentloaded'});
  await ready();
  await p.waitForFunction(()=>parseFloat(document.querySelector('.elapsed')?.textContent)>0);
  await q('.toggle').click();
  await q('.reset').click();
  await q('.step').click();
  await q('.orbit-data').click();
  await q('.orbit-detail tbody tr').last().waitFor();
  assert.equal(await q('.orbit-detail tbody tr').count(),22);
  await q('.orbit-detail').press('Escape');
  assert.equal(await q('.orbit-detail').isVisible(),false);
  await q('[data-version="raw"]').click();
  await q('pre.compact').filter({hasText:/def /}).waitFor();
  await q('[data-version="guide"]').click();
  await q('.guide-text:visible').waitFor();
  await q('[data-version="trace"]').click();
  await end(/Two full turns/);
  await measure();
  await q('.orbit-trial').selectOption('2');
  await end(/below goal/);
  await q('.orbit-mode').selectOption('clock');
  await end(/Lost ball/);
  await q('.orbit-trial').selectOption('base');
  await ready();
  await q('.orbit-mode').selectOption('published');
  await end(/Lost ball/);
  await q('.orbit-mode').selectOption('wuji');
  await q('.wuji-variant select:enabled').selectOption('dex5s-pair');
  await ready();
  assert.equal(await q('.orbit-mode').inputValue(),'feedback');
  assert.equal(p.url().split('/').pop(),'#dex5s-pair');
  await p.goto(base+'?lang=zh&slip=2#dex5s-pair',{waitUntil:'domcontentloaded'});
  await end(/未通过/);
  await measure();
  await p.setViewportSize({width:360,height:800});
  await q('.orbit-data').click();
  assert.match(await q('.orbit-detail').innerText(),/小指 5/);
  assert.deepEqual(errors,[]);
  console.log('Both languages, 9 widths, 22 targets, three controllers and Wuji hand switch passed.');
}finally{
  await browser.close();
}
