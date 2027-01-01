// Exercise the real worker, both languages, navigation, seeking and the Python inspector.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [, ,base='http://127.0.0.1:4176/',out]=process.argv;
if(out)mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const lab=page.locator('.g1-tennis');
  const el=s=>lab.locator(s);
  const read=()=>lab.evaluate(e=>({...e.dataset,status:e.querySelector('.gt-status').textContent,
    line:e.querySelector('.rv-location').textContent,path:e.querySelector('.exec-path').textContent}));
  const push=async s=>el(s).click();
  const snap=async n=>out&&lab.screenshot({path:join(out,n+'.png'),animations:'disabled'});
  const ready=async(paused=true)=>{
    await page.waitForFunction(paused=>{
      const n=document.querySelector('.g1-tennis');
      return n&&(n.querySelector('.rv-wait small')||n.dataset.ready==='true'&&n.dataset.waitingStep==='false'&&
        (!paused||/Play|Rerun|运行|重跑/.test(n.querySelector('.toggle').ariaLabel)));
    },paused,{timeout:180000});
    if(await el('.rv-wait').isVisible())throw Error(await el('.rv-wait').innerText());
    return read();
  };
  const jump=async target=>{
    await push('[data-jump="'+target+'"]');
    return ready();
  };
  for(const lang of ['en','zh']){
    await page.goto(new URL('?lang='+lang+'&gtAt=41#g1-tennis',base).href);
    const plan=await ready();
    assert.equal(plan.cursor,'41');
    assert.match(plan.path,/Policy\.act/);
    await push('.exec-button');
    assert.ok(await el('.exec-list li button').count()>8);
    await el('.exec-list li button').first().click();
    assert.equal((await read()).kind,'act');
    await push('[data-version="guide"]');
    assert.equal(await el('.gt-joints').count(),3);
    assert.equal(await el('.gt-joints .gt-value').count(),3*29);
    await el('.gt-joints summary').first().click();
    await snap(lang+'-obs');
    await push('[data-version="trace"]');
    await push('.rv-row[data-kind="clip"][data-actor="2"]:visible');
    await push('[data-version="guide"]');
    assert.equal(await el('.gt-value output').count(),29);
    await push('[data-version="raw"]');
    assert.equal(await el('.rv-hot i').textContent(),'649');
    assert.match(await el('.rv-hot code').textContent(),/pol_b\.act/);
    assert.match(await el('.rv-raw a').getAttribute('href'),/selfplay_arena\.py#L649$/);
    const hit=await jump('strike');
    assert.equal(hit.kind,'strike');
    assert.equal(hit.good,'0');
    assert.equal(hit.time,'0.9280');
    console.log(lang+' contact',page.url());
    assert.ok(Number(hit.time)<=Number(hit.cursor)*.02);
    await snap(lang+'-hit');
    const landing=await jump('land');
    assert.equal(landing.kind,'credit');
    assert.equal(landing.good,'1');
    assert.ok(+landing.time>+hit.time);
    const url=page.url();
    console.log(lang,plan.path,hit.time,landing.status,url);
    await snap(lang+'-landing');
    await push('.step');
    const step=await ready();
    assert.equal(+step.op,+landing.op+1);
    assert.equal(step.good,landing.good);
    await page.goto(base+'?lang='+lang+'&gtAt=0#g1-tennis');
    await ready();
    await page.goto(url);
    const copy=await ready();
    for(const k of ['time','cursor','op','kind','good','line'])assert.equal(copy[k],landing[k]);
    await push('.gt-compare');
    await el('.gt-results button.on').waitFor();
    assert.equal(await el('.gt-results button').count(),50);
    await snap(lang+'-compare');
    assert.equal(await el('.gt-close').evaluate(n=>n===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');
    assert.ok(await el('.gt-results button').last().evaluate(n=>n===document.activeElement));
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    assert.ok(await el('.gt-compare').evaluate(n=>n===document.activeElement));
    const back=await jump('strike');
    assert.equal(back.kind,'strike');
    assert.match(back.path,/P2/);
    for(const width of [320,350,390,580,620,765,826,930,1024,1200,1440]){
      await page.setViewportSize({width,height:width<480?844:940});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const issues=await lab.evaluate(n=>{
        const check='.stage-head,.gt-settings,.gt-world,.gt-score,.gt-time,.gt-camera,.gt-status,.program-head,.rv-controls,.command,.watch,.stage';
        const a=[...n.querySelectorAll(check)].filter(e=>e.scrollWidth-e.clientWidth>1).map(e=>e.className);
        for(const [l,r] of [['.gt-score','.gt-camera'],['.gt-status','.gt-time']]){
          if(n.querySelector(l).getBoundingClientRect().right>n.querySelector(r).getBoundingClientRect().left)a.push('overlap '+l);
        }
        if(document.documentElement.scrollWidth>innerWidth+1)a.push('page');
        return a;
      });
      assert.deepEqual(issues,[],lang+' width '+width+' '+issues.join(' '));
      if([320,390,1024].includes(width))await snap(lang+width);
    }
  }
  await page.goto(base+'?gtSeed=5009&gtAt=0#g1-tennis');
  await ready();
  await push('.rv-end');
  const match=await ready();
  assert.equal(match.done,'true');
  assert.ok(+match.good>0);
  await push('[data-version="guide"]');
  assert.equal(await el('.gt-points button').count(),+match.good);
  await snap('dual-judge');
  await el('.gt-points button').first().click();
  assert.equal((await ready()).kind,'credit');
  assert.equal((await ready()).good,'1');
  for(const [mode,variant] of [['single','compact'],['backhand','precision'],['fast','readable']]){
    const url=new URL('?gtAt=0&gtPlay='+mode+'&gtPolicy='+variant+'#g1-tennis',base);
    await page.goto(url.href);
    const start=await ready();
    assert.equal(start.mode,mode);
    assert.equal(start.variant,variant);
    await push('.step');
    const first=await ready();
    assert.equal(first.kind,'act');
    await push('.rv-end');
    const end=await ready();
    assert.equal(end.done,'true');
    assert.equal(end.line,'L1331');
    console.log(mode,variant,end.cursor,end.good,end.status);
    await snap(mode);
    await push('[data-version="guide"]');
    assert.equal(await el('.gt-shots button').count(),8);
    assert.equal(await el('.gt-shots [data-hit=true]').count(),Number(end.good));
    await snap(mode+'-judge');
    await el('.gt-shots button').nth(4).click();
    const serve=await ready();
    assert.equal(serve.kind,'serve');
    assert.ok(+serve.cursor<+end.cursor);
    await push('.reset');
    assert.equal((await ready()).cursor,'0');
  }
  await el('.sport-picker').selectOption('tiny-return');
  await page.locator('.g1-tennis').waitFor({state:'detached'});
  assert.equal(new URL(page.url()).searchParams.has('gtPlay'),false);
  await page.locator('.sport-picker').selectOption('g1-tennis');
  assert.equal((await ready(false)).mode,'dual');
  await page.waitForFunction(()=>+document.querySelector('.g1-tennis').dataset.cursor>5);
  await push('.toggle');
  await ready();
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
