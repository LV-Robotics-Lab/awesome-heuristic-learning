// The actual page, including Play, Self-play and Verify, in a single tab.
// HP_BROWSER=chrome node tools/go/trace.mjs http://127.0.0.1:4198/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {vertex} from '../../docs/lab/go63/engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--renderer-process-limit=1']});
const page=await browser.newPage({viewport:{width:1240,height:870},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const f=k=>page.locator('[data-match="'+k+'"]');
await page.addInitScript(()=>{
  const send=Worker.prototype.postMessage;
  const seen=new WeakSet();
  window.requests=[];window.updates=[];
  Worker.prototype.postMessage=function(msg,...rest){
    if(msg?.type==='load'&&!seen.has(this)){
      seen.add(this);
      this.addEventListener('message',({data:d})=>{
        const s=d.state;
        if(s)window.updates.push({kind:d.type,ply:s.ply,last:s.moves.at(-1),stamp:s.board.join(''),
          side:s.side,proposal:d.decision?.choice,paths:d.calls.map(c=>c.fn)});
      });
    }
    if(seen.has(this))window.requests.push(msg);
    return send.call(this,msg,...rest);
  };
});
const history=()=>page.evaluate(()=>({requests:window.requests,updates:window.updates}));
const shot=async id=>{if(process.env.GO_PICTURES)
  await page.locator('.go-match,.bench').first().screenshot({path:process.env.GO_PICTURES+'/'+id+'.png'})};
async function open(q){
  await page.goto(new URL(q,base).href,{waitUntil:'domcontentloaded'});
  if(q.endsWith('#go')&&q.includes('62-start'))return;
  await page.waitForFunction(()=>window.updates.length&&!document.querySelector('[data-match=new]')?.disabled||
    document.querySelector('.g-retry:not([hidden])'),null,{timeout:150000});
  assert.equal(await page.locator('.g-retry:not([hidden])').count(),0,await f('status').innerText());
}
async function wait(ply,phase){
  await page.waitForFunction(([n,p])=>document.querySelector('[data-match=board]')?.dataset.ply===String(n)&&
    document.querySelector('[data-match=summary]')?.dataset.phase===p&&!document.querySelector('[data-match=new]')?.disabled,[ply,phase]);
}
async function pixel(p){
  return page.evaluate(p=>{
    const c=document.querySelector('[data-match=board]'),ctx=c.getContext('2d'),scale=c.width/662;
    const x=Math.floor((43+p%19*32)*scale),y=Math.floor((43+Math.floor(p/19)*32)*scale);
    return Array.from(ctx.getImageData(x,y,1,1).data.slice(0,3)).reduce((a,b)=>a+b)/3;
  },p);
}
async function proposals(n,mode='self'){
  const before=await history();
  const ply=n-1;
  await f('probe').click();await wait(ply,'proposed');
  const paused=await history(),log=paused.updates.at(-1);
  assert.deepEqual(log.paths,['state','search']);
  assert.equal(log.kind,'proposed');
  assert.equal(log.stamp,before.updates.at(-1).stamp,'search changed the board');
  assert.equal(await f('board').getAttribute('data-proposed'),vertex(log.proposal));
  assert.equal(await f('path').innerText(),'state → search');
  const top=f('candidates').locator('[data-p]').first();
  assert.equal(+(await top.getAttribute('data-p')),log.proposal);
  const alt=f('candidates').locator('[data-p]').nth(1),p=+(await alt.getAttribute('data-p'));
  const plain=await pixel(p);
  await alt.hover();
  const ghost=await pixel(p);
  assert.ok(n%2?ghost<plain:ghost>plain,'wrong candidate stone color '+[n,plain,ghost]);
  await page.mouse.move(0,0);
  if(mode==='records'){
    assert.ok(!(await f('record-flow').innerText()).includes('accept'));
    assert.ok((await f('checked').innerText()).includes('0 / '));
  }
  await page.waitForTimeout(210);
  assert.deepEqual(await history(),paused,'paused search advanced');
  await f('probe').click();await wait(n,'computed');
  const done=await history(),played=done.updates.at(-1);
  assert.deepEqual(played.paths,['state','search','play','state']);
  assert.deepEqual(done.requests.slice(-2).map(x=>x.type),['advance','commit']);
  assert(!done.requests.slice(-2).some(x=>'move' in x));
  assert.equal(played.last,log.proposal);
  assert.equal(played.stamp[log.proposal],String(log.side));
  assert.equal(await f('board').getAttribute('data-last'),vertex(log.proposal));
  assert.equal(await f('board').getAttribute('data-proposed'),'');
  const stone=await pixel(played.last);assert.ok(n%2?stone<68:stone>172,'drawn stone color '+stone);
}
try{
  await open('?lang=en&player=62-start&move=24&view=guide#go');
  await page.locator('.hp-go canvas[data-ply="24"]').waitFor();
  const score=page.locator('.guide-text .move-scores');
  assert.match(await score.innerText(),/F17/);
  const line=()=>page.locator('.tools .step').click();
  await line();await line();
  await page.locator('[data-version=guide]').click();
  await score.waitFor({state:'hidden'});
  assert.equal(await score.evaluate(n=>n.hidden),true);
  for(let k=1;k<=7;k++)await line();
  await page.locator('[data-version=guide]').click();
  assert.match(await score.innerText(),/Move 25/);
  assert.equal(await page.locator('.hp-go canvas').getAttribute('data-ply'),'24');
  await line();await line();await line();
  const choice=await page.locator('.hp-go canvas').getAttribute('data-proposed');
  assert.ok(choice);
  await line();
  assert.equal(await page.locator('.hp-go canvas').getAttribute('data-last'),choice);
  console.log('6.2 starter clears old scores before decision 25 and commits',choice);
  for(const player of ['63-start','62-selected','63-selected']){
    await open('?lang=en&move=0&calls=1&player='+player+'#go');
    await wait(0,'start');
    await proposals(1);await proposals(2);
    await f('step').click();await wait(3,'computed');
    const h=await history(),first=h.updates.at(-1).last;
    await open('?lang=en&move=3&player='+player+'#go');
    await wait(3,'computed');
    assert.equal(await f('auto').textContent(),'Resume');
    assert.equal((await history()).updates.at(-1).last,first);
    console.log(player,'proposal → placement, side colors, direct move link',vertex(first));
  }
  await open('?lang=en&player=62-start&rival=pachi&game=1&move=0#go-check');
  await wait(0,'start');await proposals(1,'records');
  assert.match(await f('record-flow').innerText(),/RecordCheck.accept/);
  await f('probe').click();await wait(2,'recorded');
  assert.equal(await f('path').innerText(),'play → state');
  assert.equal(await f('candidates').locator('[data-p]').count(),0);
  assert.match(await f('summary').innerText(),/record/i);
  assert.equal(await f('calls').locator('[data-origin=record]').count(),1);
  assert.equal((await history()).requests.at(-1).type,'play');
  await shot('verified-response');
  await f('auto').click();await page.waitForFunction(()=>window.updates.at(-1).ply>=3);
  await f('auto').click();
  await page.waitForTimeout(50);
  const frozen=await history();
  await page.waitForTimeout(510);assert.deepEqual(await history(),frozen,'pause during watch');
  console.log('Record origin, no stale policy rows, pause during live verification');
  await open('?lang=en&player=62-start&calls=1#go63');
  await f('manual').check();
  await f('pass').click();await wait(1,'proposed');
  assert.equal(await f('path').innerText(),'play → state → search');
  assert.equal(await f('calls').locator('[data-origin=human]').count(),1);
  const p=await f('board').getAttribute('data-proposed');
  await shot('live-proposal');
  await f('probe').click();await wait(2,'computed');
  assert.equal(await f('path').innerText(),'play → state → search → play → state');
  assert.equal(await f('board').getAttribute('data-last'),p);
  await f('undo').click();await wait(0,'start');
  await f('manual').uncheck();await f('pass').click();await wait(2,'computed');
  assert.equal(await f('board').getAttribute('data-last'),p);
  await page.reload({waitUntil:'domcontentloaded'});await wait(2,'restored');
  assert.equal(await f('board').getAttribute('data-last'),p);
  assert.equal(await f('calls').locator('[data-origin=recomputed]').count(),1);
  console.log('Play as Black, pause reply, commit, undo, recompute, reload',p);
  for(const [route,lang] of [['go63','en'],['go-check','zh'],['go','en']]){
    const player=route==='go'?'63-start':'62-start';
    await open('?calls=1&move=0&lang='+lang+'&player='+player+'#'+route);
    for(const width of [320,375,821,1320]){
      await page.setViewportSize({width,height:880});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const wide=await page.evaluate(()=>Array.from(document.querySelectorAll('.g-top,.g-tools,.g-side,.g-scroll,.g-report,.g-records'))
        .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
      assert.deepEqual(wide,[],route+' '+width+' '+JSON.stringify(wide));
      if(width===320)await shot(route+'320');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Controls fit 320, 375, 821 and 1320 px');
}finally{if(errors.length)console.error(errors);await browser.close()}
