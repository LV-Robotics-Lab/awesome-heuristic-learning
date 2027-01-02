// Test the public controls and the data actually returned by the gallery worker.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {current,modes} from '../../../docs/lab/pen/fingers/menu.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const plan=JSON.parse(readFileSync(new URL('../../../docs/lab/pen/fingers/plan.json',import.meta.url)));
const base=new URL(process.argv[2]),source=process.argv[3];
if(source&&!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('Use local fixtures only on loopback');
const keys=[];
for(let p=0;p<3;p++)for(let h=0;h<6;h++){
  const pair=String(p)+h;
  for(const rule of modes(pair)){
    const key=pair+rule;
    keys.push(key);
    assert.ok(plan.groups[key]);
    for(const seed of [845230,845741,845742,845997]){
      const cfg=current(new URLSearchParams('grip=fingers-'+key+'&seed='+seed));
      assert.equal(cfg.key,key);
      assert.equal(cfg.seed,seed);
      assert.equal(cfg.split,plan.splits[Math.floor((seed-plan.first)/plan.size)]);
    }
  }
}
assert.deepEqual(keys.sort(),Object.keys(plan.groups).sort());
const chrome=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await chrome.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],q=s=>page.locator(s).first(),click=s=>q(s).click();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(40000);
  if(source){
    const files=new Map(Object.keys(plan.scripts).map(file=>[new URL('media/sources/finger-lengths/'+file+'.txt',base).href,file]));
    await page.route('**/media/sources/finger-lengths/**',route=>{
      const path=files.get(route.request().url());
      if(!path)return route.abort();
      return route.fulfill({contentType:'text/plain',body:readFileSync(join(source,'runtime/policies',path))});
    });
  }
  await page.addInitScript(()=>{
    const Original=Worker;
    window.Worker=class extends Original{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:d})=>{
          if(!d.finger)return;
          window.lastPen=d;
          if(d.start)window.fingerStart=d;
        });
      }
    };
  });
  async function start(key,seed){
    await page.waitForFunction(([k,n])=>window.lastPen?.finger?.key===k&&lastPen.finger.seed===n,[key,seed]);
    await q('.step:enabled').waitFor();
    const script=plan.groups[key].script;
    const bytes=plan.scripts[script].bytes;
    assert.equal(await q('.program-size').innerText(),bytes.toLocaleString('en-US')+' B');
    assert.equal(await q('.pf-seed select').inputValue(),String(seed));
    assert.equal(await q('.pf-rule select').inputValue(),key[2]);
    assert.equal(await q('.pf-pair select').inputValue(),key.slice(0,2));
    assert.ok((await q('.original-link').getAttribute('href')).endsWith('/policies/'+script));
  }
  async function touch(){
    await click('.pf-touch');
    await page.waitForFunction(()=>lastPen.finger.touch!=null||lastPen.finger.ground!=null);
    const d=await page.evaluate(()=>lastPen);
    assert.ok(d.finger.touch>0);
    assert.equal(d.finger.steps,d.finger.touch);
    assert.equal(d.finger.written,Number(await q('.pf-active').innerText()));
    return d;
  }
  async function check(name){
    for(const width of [320,375,430,768,820,940,1024,1160,1440]){
      await page.setViewportSize({width,height:930});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const issues=await page.evaluate(()=>{
        const stage=document.querySelector('.stage').getBoundingClientRect();
        const boxes=[...document.querySelectorAll('.stage-head strong,.stage-head select,.elapsed,.pen-grip,.pf-touch,.pf-poses,.stage .home,.pool-finish,.stage .measure>span')]
          .filter(e=>e.offsetWidth&&e.offsetHeight&&e.closest('.stage'));
        const out=[];
        for(const [i,n] of boxes.entries()){
          const x=n.getBoundingClientRect();
          if(x.left<stage.left-1||x.right>stage.right+1)out.push('outside '+n.outerHTML.slice(0,50)+' '+[x.left,x.right,stage.left,stage.right]);
          for(const m of boxes.slice(i+1)){
            const y=m.getBoundingClientRect();
            if(Math.min(x.right,y.right)>Math.max(x.left,y.left)+1&&Math.min(x.bottom,y.bottom)>Math.max(x.top,y.top)+1)
              out.push(n.outerHTML.slice(0,30)+' × '+m.outerHTML.slice(0,30));
          }
        }
        if(document.documentElement.scrollWidth>innerWidth+1)out.push('page overflow');
        return out;
      });
      if(issues.length&&process.env.SHOTS)await q('.bench').screenshot({path:join(process.env.SHOTS,'error-'+width+'.png')});
      assert.deepEqual(issues,[],name+' '+width+' '+issues.join(' '));
      if(process.env.SHOTS&&[320,1440].includes(width))await q('.bench').screenshot({path:join(process.env.SHOTS,name+'-'+width+'.png')});
    }
  }
  await page.goto(new URL('?grip=fingers#pen',base).href,{waitUntil:'domcontentloaded'});
  await start('05t',845230);
  const first=await touch();
  assert.equal(first.finger.steps,46);
  await check('first');
  await click('[data-version=guide]');
  await click('.pf-detail summary');
  assert.equal(await page.locator('.pf-detail code span').count(),176);
  await q('.pf-on').waitFor({timeout:3000});
  assert.equal(await page.locator('.pf-on').count(),22);
  for(let j=0;j<22;j++){
    await q('.pf-detail select').selectOption(String(j));
    const column=first.finger.written;
    assert.equal(await q('.pf-live div:nth-child(2) b').innerText(),first.finger.targets[column][j].toFixed(4));
    assert.equal(await q('.pf-live div:nth-child(3) b').innerText(),first.finger.actual[j].toFixed(4));
    assert.ok((await q('.pf-sum').innerText()).startsWith('['+(8*j+column)+']'));
  }
  await click('[data-version=raw]');
  assert.equal(await q('.compact span').textContent(),await page.evaluate(()=>fingerStart.raw));
  await click('[data-version=trace]');
  await click('.step');
  assert.equal(await page.evaluate(()=>lastPen.finger.steps),46);
  await click('.pool-finish');
  await page.waitForFunction(()=>lastPen.finger.score);
  const finish=await page.evaluate(()=>lastPen.finger.score);
  assert.ok(finish.passed&&finish.steps===12000);
  console.log('T · 05t',finish);
  async function openRecords(){
    await click('.check-toggle');
    await q('.pf-records tbody tr').waitFor({timeout:6000});
    for(const width of [320,375,430,600,700,1440]){
      await page.setViewportSize({width,height:930});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1||
        [...document.querySelectorAll('.pf-records table,.pf-browse,.pf-records tr')]
          .some(el=>el.scrollWidth>el.clientWidth+1&&el.clientWidth>0)),false,'paired table '+width);
      if(process.env.SHOTS&&[320,1440].includes(width))await q('#run-checks').screenshot({path:join(process.env.SHOTS,'pairs-'+width+'.png')});
    }
  }
  await openRecords();
  assert.equal(await page.locator('.pf-records tbody tr').count(),5);
  await q('.pf-band').selectOption('1');
  await q('.pf-seen').selectOption('79');
  const picked=q('.pf-records tr.picked');
  assert.match(await picked.innerText(),/30\.83 turns/);
  assert.match(await picked.innerText(),/Floor 21\.200 s/);
  await click('.pf-diff');
  assert.notEqual(await q('.pf-seen').inputValue(),'79');
  assert.deepEqual(await page.locator('.pf-records tr.picked [data-pass]').evaluateAll(xs=>xs.map(x=>x.dataset.pass).sort()),['0','1']);
  assert.equal(await q('.pf-seed select').inputValue(),'845230');
  await q('.pf-band').selectOption('4');
  await q('.pf-seen').selectOption('13');
  for(const [mode,steps,held] of [['a',4902,6],['g',12000,7]]){
    if(mode==='g')await openRecords();
    await click('.pf-records tr[data-mode='+ mode +'] button');
    await start('05'+mode,845755);
    await click('.pool-finish');
    await page.waitForFunction(()=>lastPen.finger.score);
    const value=await page.evaluate(()=>lastPen.finger);
    assert.equal(value.hold,held);
    assert.equal(value.score.steps,steps);
    assert.equal(value.score.passed,mode==='g');
    assert.equal(value.score.turns.toFixed(4),mode==='g'?'26.4591':'12.4189');
  }
  await q('.pf-seed select').selectOption('845230');
  await start('05g',845230);
  await q('.pf-rule select').selectOption('s');
  await start('05s',845230);
  const baseTouch=await touch();
  assert.deepEqual(first.observation,baseTouch.observation);
  await q('.pf-seed select').selectOption('845742');
  await start('05s',845742);
  await q('.pf-rule select').selectOption('a');
  await start('05a',845742);
  const ablation=await touch();
  assert.equal(ablation.finger.hold,6);
  assert.ok(!Object.hasOwn(ablation.finger.fields,'_fi'));
  await q('.pf-rule select').selectOption('t');
  await start('05t',845742);
  const tuned=await touch();
  assert.equal(tuned.finger.hold,ablation.finger.hold);
  assert.deepEqual(tuned.observation,ablation.observation);
  assert.deepEqual(tuned.finger.targets,ablation.finger.targets);
  assert.ok(Object.hasOwn(tuned.finger.fields,'_fi'));
  await q('.pf-rule select').selectOption('m');
  await start('05m',845742);
  const varying=await touch();
  assert.ok([7,8,9,11].includes(varying.finger.hold));
  await q('.pf-pair select').selectOption('23');
  await start('23s',845742);
  assert.ok(await q('.pf-rule select').isDisabled());
  await page.goto(new URL('?lang=zh&grip=fingers-25g&seed=845997#pen',base).href,{waitUntil:'domcontentloaded'});
  await start('25g',845997);
  const c=await touch();
  assert.ok(!Object.hasOwn(c.finger.fields,'_fi'));
  await check('last');
  await q('.pen-grip select').selectOption('standard');
  await q('.step:enabled').waitFor();
  assert.equal(await page.locator('.pf-rule').count(),0);
  assert.equal(new URL(page.url()).searchParams.get('grip'),null);
  assert.deepEqual(errors,[]);
  console.log('OK · 44 choices + 5 ablations · 22 target angles · 18 layouts · same release · 60 s');
}finally{await chrome.close()}
