// Fresh Chromium profile, live local build. The test route below damages
// one local policy response only in the final integrity test.
import {launch,site} from './context.mjs';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const out=process.argv[2];
if(out)await mkdir(out,{recursive:true});
const {browser,page:p,ctx,errors}=await launch();
p.setDefaultTimeout(30000);
const q=css=>p.locator('.pcp '+css);
const root=p.locator('.pcp');
const click=css=>q(css).click();
const step=()=>click('.pcp-call');
const data=key=>root.getAttribute('data-'+key);
const selected=()=>q('.pt-method').inputValue();
const phase=(key,n=0)=>p.waitForSelector('.pg[data-event="'+key+'"][data-issued="'+n+'"][aria-busy="false"]');
const wait=ms=>p.waitForTimeout(ms);
const finish=async()=>{
  await click('.pg-end');await p.waitForSelector('.pg[data-complete="true"]');
};
const skip=async k=>{
  await q('.pg-examples').selectOption(String(k));
  await p.waitForSelector('.pg[data-event="reset"][data-seed="'+k+'"][aria-busy="false"]');
};
const switchTo=async (n,seed)=>{
  await q('.pt-method').selectOption(String(n));
  await p.waitForSelector('.pg[data-push-policy="'+n+'"][data-event="reset"][data-seed="'+seed+'"]');
  const u=new URL(p.url()).searchParams;
  assert.equal(u.get('pushPolicy'),String(n));assert.equal(u.get('pushSeed'),String(seed));
};
const shot=async name=>{
  if(out)await root.screenshot({path:join(out,name+'.png'),animations:'disabled'});
};
const load=async (n,w,zh,seed)=>{
  await p.setViewportSize({width:w,height:930});
  const url=new URL('?pushPolicy='+n+(zh?'&lang=zh':'')+(seed!=null?'&pushSeed='+seed:'')+'#pixel',site);
  await p.goto(url.href);
  await phase('reset');
  assert.equal(await selected(),String(n));
  assert.equal(Number(await data('seed')),seed??(n===283?100000:300000));
  assert.equal(await q('.pt-method option').count(),5);
  assert.equal(await q('.seed option').count(),seed==null?1000:1001);
};
const box=async()=>{
  const issues=await p.evaluate(()=>{
    const root=document.querySelector('.pcp'),problems=[];
    if(root.scrollWidth>root.clientWidth+1)problems.push('root');
    for(const e of root.querySelectorAll('.stage-head,.measure,.pg-tools,.pcp-lab,.pcp-lab aside,.pg-state,.pcp-rows,.pg-outcomes code,.editor-head,.pcp-readout>div,.tools')){
      if(!e.offsetWidth)continue;
      if(e.scrollWidth>e.clientWidth+1)problems.push([e.className,e.scrollWidth,e.clientWidth]);
    }
    return problems;
  });
  assert.deepEqual(issues,[]);
};
const inspect=async n=>{
  await p.locator('.check-toggle').click();
  assert.match(await p.locator('#check-title').innerText(),new RegExp('Policy Golf.*'+n));
  assert.equal(await p.locator('#run-checks').getAttribute('data-result'),'push-golf/results.csv');
  await p.locator('.check-toggle').click();
};
const state=()=>p.evaluate(()=>{
  const b=document.querySelector('.pg'),q=s=>b.querySelector(s);
  const stamp=s=>{
    const c=q(s),values=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let key=0;
    for(const n of values)key=Math.imul(16777619,key^n)>>>0;
    return key;
  };
  return {event:b.dataset.event,seed:b.dataset.seed,issued:b.dataset.issued,first:b.dataset.first,
    score:q('.pcp-score').title,disc:q('.pcp-disc b').textContent,target:q('.pcp-goal b').textContent,
    camera:q('.pcp-input').dataset.camera,count:q('.pcp-count').textContent,board:stamp('.pcp-scene'),
    rgb:stamp('.pcp-input'),op:q('.pcp-at').textContent,trace:q('.exec-path').textContent,
    value:q('.pcp-value').textContent,status:q('.pcp-status b').textContent,
    numbers:[...b.querySelectorAll('.pg-state code')].map(e=>e.textContent)};
});
const trial=async label=>{
  const before=await state();
  await click('.pg-try');
  assert.equal(await q('.pg-outcomes section').count(),0);
  await q('.pg-comparison').click({position:{x:105,y:72}});
  await p.waitForSelector('.pg-outcomes[data-verified="true"] section');
  assert.equal(await q('.pg-outcomes code').count(),6);
  assert.equal(await q('.pg-policy code').first().textContent(),'× '+before.target);
  assert.notEqual(await q('.pg-policy code').first().textContent(),await q('.pg-manual code').first().textContent());
  const origin=await q('.pg-policy code').nth(1).textContent();
  const a=await q('.pg-manual code').first().textContent();
  await box();await shot(label+'-trial');
  await q('.pg-comparison').press('ArrowRight');
  await q('.pg-comparison').press('Enter');
  await p.waitForSelector('.pg-outcomes[data-verified="true"] section');
  assert.notEqual(a,await q('.pg-manual code').first().textContent());
  await click('.pg-try');
  assert.deepEqual(await state(),before);
  await click('.pcp-command');
  await phase('step',Number(before.issued)+1);
  assert.equal('● '+(await state()).disc,origin);
  assert.equal((await state()).target,before.target);
};
async function code(name,line,fragment){
  await click('.pcp-at');
  const expected=await readFile(new URL('../../docs/lab/push-golf/'+name,import.meta.url),'utf8');
  const rows=await q('.pcp-file>div').allTextContents();
  assert.equal(rows.join('\n'),expected);
  const expr=await q('.pcp-file mark').textContent();
  assert(expr.includes(fragment),expr);
  assert.equal(await q('.pcp-file .pcp-active').getAttribute('data-line'),String(line));
  assert((await q('.pcp-open').getAttribute('href')).endsWith('#L'+line));
  await click('.pcp-at');
}
async function testVision(){
  await load(360,1400,false);
  await inspect(360);await box();
  const opening=await state();
  assert.deepEqual(opening.numbers,[]);
  assert.equal(opening.target,'—');
  assert.equal(opening.event,'reset');
  await step();await phase('read');
  assert(await q('.pcp-channel button:last-child').isDisabled());
  await step();await phase('mask');
  assert.equal((await state()).trace,'episode › play › argwhere');
  await q('.pcp-input').click({position:{x:49,y:49}});
  assert.match(await q('.pg-rgb').innerText(),/\[\d+,\d+\]/);
  const mask=await p.evaluate(()=>{
    const c=document.querySelector('.pcp-input');
    const raw=()=>c.getContext('2d').getImageData(0,0,96,96).data;
    const a=raw();
    document.querySelector('.pcp-channel button:last-child').click();
    const b=raw();
    let count=0;
    for(let j=0;j<a.length;j+=4){
      const bit=Math.max(a[j],a[j+1],a[j+2])<185;
      if(b[j]!==255*bit||b[j]!==b[j+1]||b[j]!==b[j+2])throw Error('Mask mismatch');
      count+=Number(bit);
    }
    return count;
  });
  assert.equal((await state()).value,mask+' px');
  await shot('rgb-mask');
  await code('pusht-pixels.py.txt',2,'argwhere');
  await click('.exec-button');
  assert.equal(await q('.exec-list li').count(),3);
  await click('.exec-list li:nth-child(2) button');
  await phase('read');
  assert.equal((await state()).rgb,opening.rgb);
  assert(await q('.pcp-channel button:last-child').isDisabled());
  for(const op of ['mask','center','moment','axis','need','angle','rank']){
    await step();await phase(op);
    if(op==='center')assert.notEqual((await state()).board,opening.board);
    if(op==='rank')assert.match((await state()).trace,/argmax/);
  }
  await click('[data-pcp-view="targets"]');
  assert.equal(await q('.pcp-rows button').count(),6);
  assert.equal(await q('.pcp-rows .pcp-current').count(),1);
  await shot('rgb-rank');
  await click('[data-pcp-view="live"]');
  await step();await phase('choose');
  assert.equal((await state()).target,'—');
  await step();await phase('clip');
  assert.notEqual((await state()).target,'—');
  assert.equal((await state()).disc,opening.disc);
  await trial('rgb');
  await step();await phase('read',1);
  assert.equal((await state()).camera,'1');
  assert.notEqual((await state()).rgb,opening.rgb);
  assert.equal((await state()).target,'—');
  await click('.toggle');await wait(290);await click('.toggle');await wait(100);
  const paused=await state();await wait(260);assert.deepEqual(await state(),paused);
  await skip(300455);
  const start=await state();
  await finish();
  const end=await state();
  await shot('rgb-300455');
  assert.equal(await data('success'),'false');
  assert.equal(end.issued,'278');assert.equal(end.status,'Invalid XY');
  assert.equal(end.event,'clip');assert.match(end.value,/1 px · NaN · NaN/);
  await click('.pcp-lines [data-key="mask"] button');
  assert.equal((await state()).value,'1 px');
  await click('.pcp-channel button:last-child');
  await shot('rgb-300455-mask');
  // Verify the live counterfactual one step before the original command
  // becomes invalid. The main run and its rejected action must stay intact.
  await q('.pcp-history input').evaluate(slider=>{
    slider.value=String(Number(slider.max)-11);
    slider.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await phase('clip',277);
  const prior=await state();
  await click('.pg-try');
  await q('.pg-comparison').click({position:{x:110,y:120}});
  await p.waitForSelector('.pg-outcomes[data-verified="true"] section');
  assert.match(await q('.pg-policy code').last().textContent(),/Invalid XY/);
  await shot('rgb-300455-branch');
  await click('.pg-try');
  assert.deepEqual(await state(),prior);
  await finish();
  assert.deepEqual(await state(),end);
  console.log('RGB',mask,'pixels, 300455',end.issued,end.score);
  await switchTo(257,300455);
  assert.equal((await state()).board,start.board);
}
async function testState(){
  await inspect(257);
  const first=await state();
  assert.equal(first.numbers.length,5);
  assert(!await q('.pcp-input').isVisible());
  for(const op of ['read','pose','candidate']){await step();await phase(op)}
  assert.equal((await state()).trace,'episode › play › <genexpr>');
  await click('[data-pcp-view="targets"]');
  assert.equal(await q('.pcp-rows button').count(),1);
  for(let i=0;i<5;i++)await step();
  assert.equal(await q('.pcp-rows button').count(),6);
  assert.equal(await q('.pcp-rows .pcp-current').count(),0);
  await click('.pcp-rows [data-choice="1"]');
  assert.equal(await q('.pcp-rows button').count(),2);
  assert.match((await state()).value,/^Q1/);
  await click('[data-pcp-view="live"]');
  await code('pusht.py.txt',1,'N:=');
  for(let i=0;i<6;i++)await step();
  await phase('clip');
  await trial('state');
  await finish();
  assert.equal(await data('success'),'true');assert.equal(await data('issued'),'95');
  await p.setViewportSize({width:320,height:840});
  await skip(300360);await box();
  await finish();assert.equal(await data('issued'),'19');
  await shot('state-300360');await box();
  console.log('State 300455, 300360 both passed');
  await switchTo(283,300360);
}
async function testHold(){
  await inspect(283);
  await skip(100468);
  await box();
  await click('.pg-jump');await phase('step',151);
  assert.equal(await data('complete'),'false');assert.equal(await data('first'),'151');
  const cross=await state();assert(Number(cross.score)>.95);
  await shot('hold-first');
  await click('.pcp-at');
  assert.match(await q('.pcp-open').getAttribute('href'),/\/push-golf\/hold.py$/);
  await click('.pcp-at');
  const observed=['read','pose','idle',...Array(6).fill('candidate'),'choose'];
  for(const op of observed){await step();await phase(op,151)}
  await code('extra-pusht_hold.py.txt',1,'min(');
  await step();await phase('clip',151);
  await trial('hold');
  await click('.pcp-command');await phase('step',153);
  await click('.pcp-command');await phase('step',154);
  assert(Number((await state()).score)<.95);
  await finish();await phase('step',300);
  const end=await state();
  assert.equal(await data('success'),'false');
  assert(Math.abs(Number(end.score)-.9040737204066667)<1e-8);
  assert(await q('.pg-try').isDisabled());await box();await shot('hold-final');
  await click('.pg-jump');await phase('step',151);
  assert.equal((await state()).board,cross.board);
  await finish();assert.equal((await state()).board,end.board);
  await click('.reset');await phase('reset');
  assert.equal((await state()).count,'1 / 1');
  await skip(100000);await finish();assert.equal(await data('issued'),'300');
  assert.equal(await data('success'),'true');
  console.log('100468 first',cross.score,'last',end.score,'100000 held');
}
async function screenAndRoute(){
  await load(283,390,true);
  assert.equal(await data('seed'),'100000');
  await inspect(283);
  await skip(100468);
  await box();await shot('zh-hold');
  await switchTo(360,100468);
  await inspect(360);
  await click('.enlarge');
  assert(await p.locator('body.big-lab .bench.expanded').count());
  await switchTo(257,100468);
  assert(await p.locator('body.big-lab .bench.expanded').count());
  await click('.enlarge');
  await switchTo(360,100468);
  await step();await step();await phase('mask');
  await click('.pcp-channel button:last-child');await box();await shot('zh-mask');
  await q('.pt-method').selectOption('pixel');
  await p.waitForSelector('.pcp:not([data-push-policy]) select.pt-method');
  const fallback=new URL(p.url()).searchParams;
  assert(!fallback.has('pushPolicy')&&!fallback.has('pushSeed'));
  assert.equal(await selected(),'pixel');
  assert.equal(await q('.seed select').inputValue(),'1000');
  await box();
  // Confirm selection and routing of the legacy profile without loading its
  // third-party remote source. This is not a numerical test of that program.
  await q('.pt-method').selectOption('2032');
  await p.waitForSelector('[data-push-policy="2032"] select.pt-method');
  assert.equal(await selected(),'2032');
  assert.equal(new URL(p.url()).searchParams.get('pushPolicy'),'2032');
  await box();
  await q('.pt-method').selectOption('360');
  await phase('reset');
  assert.equal(await selected(),'360');assert.equal(await data('seed'),'300000');
  await load(257,1060,true,0);
  assert.equal((await state()).seed,'0');
  await box();await shot('zh-state');
}
async function damaged(){
  let hits=0;
  await ctx.route('**/push-golf/pusht.py.txt',async r=>{
    const body=Buffer.alloc(257,32);
    hits++;
    await r.fulfill({status:200,contentType:'text/plain',body});
  },{times:1});
  await p.goto(new URL('?pushPolicy=257#pixel',site).href);
  await p.waitForSelector('.pcp .pt-retry');
  assert.equal(hits,1);
  assert.match(await q('.pcp-waiting').innerText(),/mismatch/i);
  assert.equal(await data('event'),null);
  await click('.pt-retry');await phase('reset');
  assert.equal(await data('seed'),'300000');
  console.log('Rejected wrong SHA-256 at identical length. Retry succeeded.');
}
try{
  // Suppress third-party page decoration and prevent external loads.
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===site.origin?
    r.fallback():r.fulfill({status:204,body:''}));
  await testVision();
  await testState();
  await testHold();
  await screenAndRoute();
  await damaged();
  assert.deepEqual(errors,[]);
  console.log('Verified desktop, mobile, Chinese, English, method/seed routing and live controls.');
}catch(e){
  console.error('Stopped at',p.url(),await state().catch(()=>null));
  await shot('failure').catch(()=>{});
  throw e;
}finally{await browser.close()}
