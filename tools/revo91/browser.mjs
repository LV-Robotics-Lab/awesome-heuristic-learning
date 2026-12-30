// Exercise the served page, including selector changes, source highlights,
// command graph, independently advancing physics, reset, and mobile layout.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const {rows}=JSON.parse(readFileSync(new URL('./report.json',import.meta.url)));
const host=process.argv[2]??'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--no-first-run','--disable-background-networking','--enable-unsafe-swiftshader',
  '--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1'
]});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const el=selector=>page.locator(selector);
  const select=el('.duration select');
  const version=v=>el('.version [data-version="'+v+'"]').click();
  const value=async query=>el(query).innerText();
  const line=async n=>page.waitForFunction(n=>document.querySelector('.listing .on b')?.innerText===String(n),n);
  const ready=()=>el('.duration select:enabled').waitFor();
  const cursor=()=>page.evaluate(()=>Array.from(CSS.highlights.get('piper-current')||[],r=>r.toString()).join(''));
  const snapshot=()=>page.evaluate(()=>{
    const controls=['.duration','.home','.pool-finish','.elapsed','.hand-modes','.measure'];
    const items=controls.map(k=>document.querySelector(k)).filter(q=>!!q?.offsetWidth);
    const boxes=items.map(q=>q.getBoundingClientRect());
    const issue=[];
    for(const [i,a] of boxes.entries()){
      if(a.left<0||a.right>innerWidth)issue.push([i,'bounds']);
      for(let j=i+1;j<boxes.length;j++){
        const b=boxes[j];
        if(a.left<b.right&&a.top<b.bottom&&a.right>b.left&&a.bottom>b.top)issue.push([i,j]);
      }
    }
    const measure=document.querySelector('.measure');
    return [document.documentElement.scrollWidth-innerWidth,measure.scrollWidth-measure.clientWidth,issue];
  });
  async function finish(key){
    const row=rows.find(r=>r.key===key);
    await el('.pool-finish').click();
    await el('.pool-finish').waitFor({state:'hidden'});
    assert.deepEqual(await el('.measure b').allInnerTexts(),[
      row.turns.toFixed(4),String(row.air_frames),row.score.toFixed(3)
    ]);
    assert.equal(await value('.elapsed'),'20.000 s');
    assert.deepEqual(await snapshot(),[0,0,[]]);
    console.log(key,row.turns,row.air_frames);
  }
  for(const [lang,width] of [['en',1320],['zh',375]]){
    await page.setViewportSize({width,height:887});
    await page.goto(new URL('?lang='+lang+'&ballPolicy=91#ball',host).href,{waitUntil:'domcontentloaded'});
    await ready();
    assert.equal(await select.inputValue(),'91');
    assert.equal(await value('.program-size'),'91 B');
    assert.equal(await el('.duration option').count(),16);
    assert.deepEqual(await snapshot(),[0,0,[]]);
    await el('.check-toggle').click();
    assert.match(await value('#run-checks'),/130,000/);
    await el('.check-toggle').click();
    await version('guide');
    assert.equal(await value('.joint b'),'—');
    assert.equal(await el('.waveform circle').isVisible(),false);
    await version('raw');
    assert.equal(await el('.compact').evaluate(e=>e.firstChild.data.length),91);
    assert.match(await el('.original-link').getAttribute('href'),/\/revo3\/controller\.py$/);
    for(const [i,piece] of ['x=array([*b','x/80-.4','x+16*d.time','sin(x+16*d.time)','d.ctrl=x/80','mj.mj_step'].entries()){
      await el('.step').click();await line(i+1);
      assert.ok((await cursor()).includes(piece),piece);
      assert.equal(await value('.elapsed'),i===5?'0.002 s':'0.000 s');
    }
    await page.waitForTimeout(170);
    assert.equal(await value('.elapsed'),'0.002 s');
    await version('guide');
    assert.equal(await value('.joint b'),(.175+.3*Math.sin(46)).toFixed(5));
    assert.equal(await el('.waveform circle').isVisible(),true);
    assert.match(await value('.joint code'),/x\[5\].*46/);
    await el('.joint select').selectOption('0');
    assert.equal(await value('.joint b'),(35/80-.4+.3*Math.sin(35)).toFixed(5));
    await version('trace');
    await el('.exec-button').click();
    assert.match(await value('.exec-list'),/math\.sine/);
    assert.match(await value('.exec-list'),/mj_step/);
    await el('.exec-button').click();
    await finish('nominal');
    await el('.reset').click();
    await page.waitForFunction(()=>document.querySelector('.elapsed')?.textContent==='0.000 s');
    assert.deepEqual(await el('.measure b').allInnerTexts(),['0.0000','0','0.0 mm']);
    for(const key of lang==='en'?['1','static']:['10','low']){
      await select.selectOption('91-'+key);await ready();
      assert.equal(new URL(page.url()).searchParams.get('ballTrial'),key);
      const bytes=rows.find(r=>r.key===key).bytes;
      assert.equal(await value('.program-size'),bytes+' B');
      await version('raw');
      assert.equal(await el('.compact').evaluate(e=>e.firstChild.data.length),bytes);
      await version('trace');
      await finish(key);
    }
    await select.selectOption('dot');await ready();
    assert.equal(await value('.program-size'),'103 B');
    const query=new URL(page.url()).searchParams;
    assert.equal(query.has('ballTrial')||query.has('ballPolicy'),false);
    assert.equal(query.get('thumb'),'dot');
    assert.ok((await value('.listing')).includes('8go.7.;GG'));
    await select.selectOption('91-2');await ready();
    assert.equal(new URL(page.url()).searchParams.has('thumb'),false);
    await el('[data-hand="pinky"]').click();
    const after=new URL(page.url());
    assert.equal(after.hash,'#wuji');
    assert.ok(!after.searchParams.has('ballPolicy')&&!after.searchParams.has('ballTrial'));
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
