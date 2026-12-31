// Exercise the published worker through the same buttons used by readers.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4304/');
const out=process.argv[3]||'agendex-results';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[];
const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
page.setDefaultTimeout(45000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' HTTP '+r.status())});
const q=s=>page.locator(s);
const ready=(n,ops)=>q('.exec-bar[data-cycle="'+n+'"]'+(ops?'[data-operations="'+ops+'"]':'')).waitFor({state:'attached'});
async function shot(name){
  if(process.env.HP_SCREENSHOTS)await q('.bench').screenshot({path:join(out,name+'.png')});
}
async function fit(name){
  for(const width of [1440,920,821,768,375,320]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const issues=await page.evaluate(()=>{
      const selectors=['.stage-head','.measure','.tools','.editor-head','.exec-bar','.ag-views','.ag-sensing','.exec-list','.scrollcode'];
      const over=selectors.filter(s=>{
        const el=document.querySelector(s);
        return el.clientWidth>0&&el.scrollWidth>el.clientWidth+2;
      });
      const items=[...document.querySelectorAll('.grasp-jump,.pool-finish,.home,.ag-sensing,.ag-views')]
        .filter(b=>!b.hidden&&b.offsetWidth);
      for(let i=0;i<items.length;i++)for(const b of items.slice(0,i)){
        const r=items[i].getBoundingClientRect(),s=b.getBoundingClientRect();
        if(r.left<s.right&&r.right>s.left&&r.top<s.bottom&&r.bottom>s.top)
          over.push(items[i].className+' overlaps '+b.className);
      }
      return over;
    });
    if([1440,320].includes(width))await shot(name+'-'+width);
    assert.deepEqual(issues,[],name+' '+width+'px '+issues);
  }
  await page.setViewportSize({width:1440,height:930});
}
async function highlighted(lines){
  const found=await page.evaluate(()=>{
    const node=document.querySelector('.compact').firstChild;
    if(!node.data.startsWith('# dynamic_grasping/candidate4.py\n'))throw Error('Wrong source');
    function ids(name){
      return [...(CSS.highlights.get(name)||[])].map(range=>{
        const before=node.data.slice(0,range.startOffset).split('# cloud_grasp/policy.py\n');
        if(range.startContainer!==node||!node.data.slice(range.startOffset).startsWith(range.toString()+'\n'))
          throw Error('Incorrect range');
        return before.length===1?before[0].split('\n').length-1:-before[1].split('\n').length;
      });
    }
    return {last:ids('piper-current'),other:ids('piper-visits'),label:document.querySelector('.watch output').textContent};
  });
  const n=lines.at(-1);
  assert.deepEqual(found.last,[n]);
  assert.deepEqual(new Set(found.other),new Set(lines.filter(i=>i!==n)));
  assert.equal(found.label,(n>0?'candidate4.py':'policy.py')+' · L'+Math.abs(n));
}
const elapsed=()=>q('.elapsed').innerText();
const pixels=()=>q('.robot-view').evaluate(c=>c.toDataURL().slice(-2048));
async function choose(kind){
  await q('.ag-scene').selectOption(kind);
  await ready(0);
  await q('.robot-view').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('graspScene'),kind==='static'?null:kind);
  assert.equal(await q('.ag-scene').inputValue(),kind);
}
async function inspect(kind,idx,zh){
  const record=JSON.parse(await readFile(join(out,'chrome-'+kind+'-'+idx+'.json'),'utf8'));
  const {waited,best}=record.result;
  const stop=kind==='belt'?30:145;
  assert.equal(await q('.seed select').inputValue(),String(idx));
  await ready(0);
  await q('.grasp-jump').click();await ready(waited+stop+1,3);
  assert.equal(await elapsed(),((waited+stop)/120).toFixed(3)+' s');
  const note=q('.ag-grip-data:visible');
  const content=await note.innerText();
  if(kind==='belt'){
    assert.ok(content.includes((record.layout.speed*1000).toFixed(1)+' mm/s'));
    assert.ok(content.includes((record.result.report.speed*1000).toFixed(3)+' mm/s'));
  }else{
    assert.match(content,zh?/对齐位移/:/Alignment/);
    const fit=record.frames[stop].control;
    const expected=(Math.hypot(...fit.align)*1e6).toFixed(3)+' µm';
    assert.ok(fit.lines.includes(252)&&content.includes(expected));
    assert.ok((await q('.ag-sensing').textContent()).includes(expected));
  }
  assert.doesNotMatch(await q('.measure').textContent(),/Pass|Miss|通过/);
  if(idx===20000)await fit(kind+'-stop');
  await note.locator('summary').click();
  await note.locator('pre').filter({hasText:kind==='belt'?/_velocity/:/_register/}).waitFor();
  await q('.exec-button').click();
  assert.match(await q('.exec-list').textContent(),kind==='belt'?/Dynamic.step › Dynamic._plan › _velocity/:/Dynamic.step › Dynamic._register/);
  assert.match(await q('.exec-list').textContent(),/Arm.ik/);
  await q('.exec-button').click();
  await q('[data-version="raw"]').click();
  await highlighted(record.frames[stop].control.lines);
  await shot(kind+'-source-'+idx);
  await q('[data-version="trace"]').click();
  const before=await pixels();
  await q('.ag-views button').last().click();
  assert.notEqual(await pixels(),before);
  await shot(kind+'-cloud-'+idx);
  await q('.ag-views button').last().click();
  await q('.pool-finish').click();await ready(waited+481,8);
  assert.equal(await elapsed(),((waited+480)/120).toFixed(3)+' s');
  assert.ok((await q('.measure').textContent()).includes((zh?'通过':'Pass')+best+' / 121'));
  await shot(kind+'-end-'+idx);
  await q('.reset').click();await ready(0);
  assert.equal(await elapsed(),'0.000 s');
  assert.doesNotMatch(await q('.measure').textContent(),/Pass|Miss|通过/);
  console.log('Verified',kind,idx,zh?'zh':'en','checkpoint',stop,'wait',waited,'best',best);
}
try{
  await page.goto(new URL('?graspScene=belt#agendex',base).href,{waitUntil:'domcontentloaded'});
  await ready(0);await fit('belt-start');
  assert.equal(await q('.ag-scene').inputValue(),'belt');
  await q('.check-toggle').click();await q('#run-checks').waitFor();
  assert.ok(await q('#run-checks a[href$="/agendex/motion.json"]').isVisible());
  await q('.check-toggle').click();
  await inspect('belt',20000,false);
  await choose('bowl');
  const warm=JSON.parse(await readFile(join(out,'chrome-bowl-20000.json'),'utf8'));
  await fit('bowl-start');
  const click=async (n,ops)=>{await q('.step').click();await ready(n,ops)};
  await click(1,1);await click(1,2);
  await q('[data-version="raw"]').click();
  await highlighted(warm.scans[0].control.lines);
  await q('[data-version="trace"]').click();await click(1,3);
  assert.equal(await elapsed(),'0.008 s');
  await click(2,1);assert.equal(await elapsed(),'0.017 s');
  await q('.toggle').click();
  await page.waitForFunction(()=>parseFloat(document.querySelector('.elapsed').innerText)>.45);
  await q('.toggle').click();
  await page.waitForTimeout(360);
  const paused=await elapsed(),image=await pixels();
  await page.waitForTimeout(180);assert.equal(await elapsed(),paused);
  assert.equal(await pixels(),image);
  await shot('bowl-pause');
  await q('.reset').click();await ready(0);
  await inspect('bowl',20000,false);
  await q('[data-version="guide"]').click();await q('.guide-text').waitFor();
  await q('#lang').click();
  await page.waitForFunction(()=>document.documentElement.lang==='zh-CN');
  await q('.robot-view').waitFor();await q('[data-version="trace"]').click();await ready(0);
  await q('.seed select').selectOption('20001');
  await q('.ag-sensing').waitFor();
  await fit('bowl-zh');
  await page.setViewportSize({width:320,height:900});
  await inspect('bowl',20001,true);
  await choose('belt');await inspect('belt',20001,true);
  await choose('static');
  assert.equal(await q('.seed select').inputValue(),'20001');
  await q('.grasp-jump').click();await ready(223,3);
  assert.equal(await q('.program-size').textContent(),'A077');
  assert.equal(await elapsed(),'1.850 s');
  assert.deepEqual(errors,[]);
  console.log('Switching, bilingual checks, source, held readings, pause, cameras and reset passed');
}catch(e){
  console.error('Browser errors',errors);
  await shot('failed-motion');
  throw e;
}finally{await browser.close()}
