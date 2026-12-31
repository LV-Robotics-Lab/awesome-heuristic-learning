// Test actual page controls, single steps, release identity and the preserved ball task.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import info from '../../docs/lab/wuji/model.js';
import seeds from '../../docs/lab/wuji/seeds.js';
import {handControls} from '../../docs/lab/wuji/controls.js';
function options(policy,seed,wide){
  const query=new URLSearchParams({wuji:policy});
  if(seed!=null)query.set('wujiSeed',String(seed));
  if(wide)query.set('wujiWide','1');
  return handControls('wuji',query,x=>x,()=>'').options;
}
for(const policy of ['lite','paced']){
  for(const [n,seed] of seeds.dice.entries()){
    assert.deepEqual(options(policy,seed,false),{wuji:policy,seed,wide:false,task:'dice'});
    assert.deepEqual(options(policy,seed,true),{wuji:policy,seed,wide:n>256,task:'dice'});
  }
  assert.equal(options(policy,null,true).seed,seeds.dice[257]);
}
for(const policy of ['pinky','clock']){
  assert.deepEqual(options(policy,null,true),{wuji:policy,seed:5927607605915811,wide:false,task:'balls'});
}
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4304/');
const reference=JSON.parse(await readFile(new URL('paired.json',import.meta.url),'utf8'));
const out=process.env.WUJI_PICTURES;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
const errors=[];
const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
const q=s=>page.locator(s);
const cycle=(n,ops)=>q('.exec-bar[data-cycle="'+n+'"]'+(ops?'[data-operations="'+ops+'"]':'')).waitFor({state:'attached'});
const slider=q('.wuji-seed select'),policy=q('.wuji-variant select'),toggle=q('.wuji-double');
const stamp=()=>q('.elapsed').textContent();
const seed=n=>seeds.dice[256+n];
const key=(n,wide)=>String(seed(n))+(wide?':2':'');
let zh=false;
async function shot(name){
  if(out)await q('.bench').screenshot({path:out+'/'+name+'.png'});
}
async function fit(name){
  for(const width of [1440,1180,1024,920,861,821,768,414,375,320]){
    await page.setViewportSize({width,height:900});
    const bad=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const failures=[];
      for(const s of ['.stage-head','.measure','.editor-head','.hand-modes','.tools','.exec-bar']){
        const e=document.querySelector(s);
        if(e.scrollWidth>e.clientWidth+1)failures.push(s+' overflows '+e.clientWidth+' < '+e.scrollWidth);
      }
      const rect=document.querySelector('.stage').getBoundingClientRect();
      const list=[...document.querySelectorAll('.wuji-drop,.wuji-double,.wuji-seed,.wuji-variant,.pool-finish,.home,.stage-head,.measure')]
        .filter(node=>node.offsetWidth>0&&!node.hidden);
      list.forEach((a,j)=>{
        const box=a.getBoundingClientRect();
        if(box.left<rect.left-1||box.right>rect.right+1)failures.push(a.className+' outside stage');
        for(const b of list.slice(j+1)){
          const r=b.getBoundingClientRect();
          if(box.left<r.right&&box.right>r.left&&box.top<r.bottom&&box.bottom>r.top)
            failures.push(a.className+' overlaps '+b.className);
        }
      });
      return failures;
    });
    if(width===1440||width===320)await shot(name+'-'+width);
    assert.deepEqual(bad,[],name+' '+width+'px '+bad);
  }
  await page.setViewportSize({width:1440,height:930});
}
async function verifyRelease(name,n,wide){
  await cycle(0);
  assert.equal(await policy.inputValue(),name);
  assert.equal(await slider.inputValue(),key(n,wide));
  assert.equal(await stamp(),'0.000 s');
  assert.equal(new URL(page.url()).searchParams.get('wujiWide'),wide?'1':null);
  assert.doesNotMatch(await q('.measure').textContent(),/Pass|Fail|通过|失败/);
  assert.match(await q('.wuji-drop').textContent(),/Δxyz.*mm.*°/);
  assert.match(await toggle.innerText(),wide?/1×/:/2×/);
}
async function finish(name,n,wide,layout=false){
  const trial=reference.results.find(r=>r.name===name&&r.mode===(wide?'stress':'standard'));
  const row=trial.selected.find(r=>r.number===n);
  await q('.pool-finish').click();
  await cycle(300);
  await q('.pool-finish').waitFor({state:'hidden'});
  const pass=v=>v?(zh?'通过':'Pass'):(zh?'失败':'Fail');
  const values=await q('.measure b').allTextContents();
  assert.equal(values[0],row.turns.toFixed(2));
  assert.equal(values[2],name==='paced'?pass(row.continuous)+' / '+pass(row.strict):pass(row.continuous));
  if(name==='paced')assert.equal(values[1],row.ordered_holds+' / 9');
  assert.equal(await stamp(),'6.000 s');
  if(layout)await fit('die-'+name+n+'-'+(zh?'zh':'en')+'-end');
  console.log(name,n,wide?'2x':'1x',values.join(' '));
  await q('.reset').click();await verifyRelease(name,n,wide);
}
async function step(name){
  const paced=name==='paced';
  const literal=info.sources[name].raw;
  const click=async ops=>{
    await q('.step').click();
    if(await q('.compact').isVisible()){
      const marks=paced&&ops===1?0:20;
      await page.waitForFunction(n=>CSS.highlights.get('wuji-timing')?.size>0
        && (CSS.highlights.get('wuji-column')?.size||0)===n,marks);
    }else await cycle(1,ops);
  };
  await q('[data-version="raw"]').click();
  assert.equal(await q('.compact').evaluate(el=>el.firstChild.data),literal);
  await click(1);
  const selected=()=>page.evaluate(()=>Object.fromEntries(['wuji-column','wuji-timing'].map(key=>
    [key,[...(CSS.highlights.get(key)||[])].map(r=>[r.startOffset,r.toString()])])));
  assert.ok(await q('.compact').isVisible());
  if(paced){
    const first=await selected();
    assert.equal(first['wuji-column'].length,0);
    assert.equal(first['wuji-timing'][0][1],'min(t,289)%33');
    await click(2);
  }
  const marks=await selected();
  const index=literal.indexOf('b"')+2;
  assert.deepEqual(marks['wuji-column'],Array.from({length:20},(_,j)=>[index+6*j,literal[index+6*j]]));
  assert.equal(marks['wuji-timing'][0][1],paced?'min(t,289)%33':'t//5%6');
  await shot('die-'+name+'-original');
  await page.setViewportSize({width:320,height:880});
  await shot('die-'+name+'-original-320');
  await page.setViewportSize({width:1440,height:930});
  await q('[data-version="trace"]').click();
  const assignments=paced?6:5;
  for(let i=paced?3:2;i<=assignments;i++)await click(i);
  assert.equal(await stamp(),'0.000 s');
  await click(assignments+1);
  assert.equal(await stamp(),'0.002 s');
  await q('.exec-button').click();
  const trace=await q('.exec-list').textContent();
  for(const target of ['slice','decode','ctrl.set','mj_step','contacts','tumble.push'])assert.ok(trace.includes(target),target);
  await q('.exec-button').click();
  const packed=q('.statement').filter({hasText:'packed ='});
  await packed.click();
  assert.match(await q('.legend:visible').first().innerText(),/Δxyz.*mm.*°/);
  assert.equal(await q('.target-group .target-active').count(),20);
  await packed.click();
  // Advance to the first nonzero column and pause on its selection. The clock
  // must stay still while computing all 20 targets for this new command.
  const change=paced?4:5;
  const reach=async(n,k)=>{await q('.step').click();await cycle(n,k)};
  for(let n=1;n<=change;n++)
    for(let k=n===1?assignments+2:1;k<=assignments+10;k++)await reach(n,k);
  if(paced)await reach(change+1,1);
  await reach(change+1,paced?2:1);
  assert.equal(await stamp(),(change*.02).toFixed(3)+' s');
  await q('[data-version="raw"]').click();
  const next=await selected();
  assert.deepEqual(next['wuji-column'],Array.from({length:20},(_,j)=>[index+6*j+1,literal[index+6*j+1]]));
  if(paced)assert.deepEqual(next['wuji-timing'][1],[literal.lastIndexOf('b"')+2+change,'1']);
  await q('[data-version="trace"]').click();
  await q('.reset').click();await cycle(0);
}
try{
  await page.goto(new URL('?wuji=paced&wujiWide=1#wuji',base).href,{waitUntil:'domcontentloaded'});
  await verifyRelease('paced',1,true);
  await fit('die-start');await shot('die-paired-one');
  await q('.check-toggle').click();
  await q('#run-checks a[href$="/wuji/paired.json"]').waitFor();
  await q('.check-toggle').click();
  await step('paced');await finish('paced',1,true);
  await toggle.click();await verifyRelease('paced',1,false);
  await finish('paced',1,false);
  await slider.selectOption(key(19,true));
  await verifyRelease('paced',19,true);await finish('paced',19,true,true);
  await policy.selectOption('lite');await verifyRelease('lite',19,true);
  await step('lite');
  await slider.selectOption(key(4,true));await verifyRelease('lite',4,true);
  await finish('lite',4,true);
  await slider.selectOption('0');await cycle(0);
  assert.equal(new URL(page.url()).searchParams.get('wujiWide'),null);
  assert.equal(await slider.inputValue(),'0');
  await toggle.click();await verifyRelease('lite',1,true);
  await q('#lang').click();await page.waitForFunction(()=>document.documentElement.lang==='zh-CN');
  zh=true;
  await verifyRelease('lite',1,true);
  await fit('die-zh');await page.setViewportSize({width:320,height:900});
  await policy.selectOption('paced');await verifyRelease('paced',1,true);
  await slider.selectOption(key(22,true));await verifyRelease('paced',22,true);
  await finish('paced',22,true,true);
  await toggle.click();await verifyRelease('paced',22,false);
  await finish('paced',22,false);
  await toggle.click();await verifyRelease('paced',22,true);
  await q('[data-hand="pinky"]').click();await cycle(0);
  const u=new URL(page.url());
  for(const param of ['wuji','wujiSeed','wujiWide'])assert.equal(u.searchParams.get(param),null);
  assert.equal(await policy.inputValue(),'pinky');
  assert.equal(await slider.inputValue(),'5927607605915811');
  assert.equal(await toggle.count(),0);
  await q('[data-hand="paced"]').click();await cycle(0);
  assert.equal(await slider.inputValue(),'0');
  assert.deepEqual(errors,[]);
  console.log('Paired UI checks passed');
}catch(e){
  console.error(errors);
  if(await q('.bench').count())await shot('paired-failure');
  throw e;
}finally{await browser.close()}
