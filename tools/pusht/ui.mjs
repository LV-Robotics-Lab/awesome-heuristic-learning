// End-to-end controls and visual synchronization, with no copied reference trajectories.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:4304/');
const out=process.argv[2];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
async function run(zh){
  const seed=zh?1746676748:1000;
  const p=await browser.newPage({viewport:{width:zh?320:1366,height:850}});
  p.setDefaultTimeout(24000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  let damage=zh;
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===base.origin)return r.continue();
    if(['raw.githubusercontent.com','cdn.jsdelivr.net'].includes(u.hostname)&&
       u.pathname.includes('Chorispora/pusht-2kb')){
      if(damage&&u.pathname.endsWith('/policy.py')){
        // A response of the right length but the wrong SHA must be rejected.
        return r.fulfill({status:200,body:' '.repeat(2032),headers:{'access-control-allow-origin':'*'}});
      }
      return r.continue();
    }
    return r.fulfill({status:204,body:''});
  });
  const url=new URL((zh?'?lang=zh&':'?')+'pushPolicy=2032&pushSeed='+seed+'#pixel',base);
  await p.goto(url.href);
  const q=sel=>p.locator('.pcp '+sel);
  const phase=(key,issued=0)=>p.waitForSelector('.pcp[data-event="'+key+'"][data-issued="'+issued+'"]');
  const screen=async label=>{
    if(!out)return;
    await mkdir(out,{recursive:true});
    await p.locator('.pcp').screenshot({path:join(out,(zh?'zh-':'en-')+label+'.png'),animations:'disabled'});
  };
  const state=()=>p.evaluate(()=>{
    const node=document.querySelector('.pcp'),q=s=>node.querySelector(s);
    const raw=q('.pcp-input').getContext('2d').getImageData(0,0,96,96).data;
    let rgb=0;
    for(const x of raw)rgb=Math.imul(rgb^x,16777619)>>>0;
    const row=q('.pcp-lines .on'),box=q('.pcp-scroll').getBoundingClientRect(),r=row?.getBoundingClientRect();
    return {...node.dataset,camera:q('.pcp-input').dataset.camera,rgb,
      current:q('.pcp-history input').value,score:q('.pcp-score').title,disc:q('.pcp-disc b').textContent,
      target:q('.pcp-goal b').textContent,path:q('.exec-path').textContent,location:q('.pcp-at').textContent,
      row:row?.dataset.key,source:row?.querySelector('code').textContent,
      visible:!!r&&r.top>=box.top-2&&r.bottom<=box.bottom+2};
  });
  const fits=async()=>{
    const bad=await p.evaluate(()=>{
      const root=document.querySelector('.pcp'),bad=[];
      if(document.documentElement.scrollWidth>innerWidth+2)bad.push('page');
      for(const n of root.querySelectorAll('.stage-head,.pcp-channel,.pcp-reading,.pcp-lab aside,.tools,.editor-head,.measure,.exec-bar,.pcp-docs,.pcp-readout,.pcp-targets')){
        if(!n.clientWidth)continue;
        if(n.scrollWidth>n.clientWidth+2)bad.push([n.className,n.scrollWidth,n.clientWidth]);
        if(!n.matches('.pcp-targets')&&n.scrollHeight>n.clientHeight+2)bad.push([n.className,n.scrollHeight,n.clientHeight]);
      }
      return bad;
    });
    assert.deepEqual(bad,[]);
  };
  if(zh){
    await q('.pt-retry').waitFor();
    assert.match(await q('.pcp-waiting span').textContent(),/SHA-256/);
    assert.equal(await q('.toggle').isEnabled(),false);
    damage=false;
    await q('.pt-retry').click();
  }
  await phase('reset');
  const initial=await state();
  assert.equal(initial.seed,String(seed));
  assert.equal(initial.row,'reset');
  assert.equal(initial.target,'—');
  assert.equal(initial.location,'evaluate.py L29');
  assert.equal(initial.source,'env.reset(seed=seed)');
  assert.equal(initial.complete,'false');
  assert.equal(initial.success,'false');
  assert.equal(await q('.seed option').count(),505);
  assert.equal(await q('.pt-method').inputValue(),'2032');
  assert.equal(await p.locator('#run-checks').getAttribute('data-method'),'pusht/README.md');
  assert.ok(initial.visible);
  await fits();
  const click=async key=>{await q('.pcp-call').click();await phase(key)};
  await click('wait');
  await click('mask');
  await q('.pcp-channel button').last().click();
  assert.notEqual((await state()).rgb,initial.rgb);
  await q('.pcp-channel button').first().click();
  assert.equal((await state()).rgb,initial.rgb);
  await click('see');
  const reading=await state();
  assert.match(reading.path,/episode › play › see/);
  assert.equal(reading.location,'policy.py L40');
  assert.match(reading.source,/^see\(\(yield\)\)/);
  await q('.pcp-at').click();
  assert.equal(await q('.pcp-pick').inputValue(),'policy.py');
  assert.equal(await q('.pcp-active').getAttribute('data-line'),'40');
  assert.match(await q('.pcp-open').getAttribute('href'),/\/policy.py#L40$/);
  await fits();await screen('original');
  await q('.pcp-at').click();
  await click('disc');await click('scores');await click('choose');
  const choice=await state();
  assert.equal(choice.target,'—');
  assert.equal(choice.disc,initial.disc);
  assert.equal(choice.score,initial.score);
  assert.equal(choice.location,'policy.py L49');
  await screen('contacts');await fits();
  await q('[data-pcp-view="targets"]').click();
  assert.equal(await q('.pcp-rows>div').count(),21);
  assert.equal(await q('.pcp-current').count(),1);
  if(!zh)assert.equal(await q('.pcp-current b').textContent(),'Q18');
  await fits();await screen('scores');
  await q('[data-pcp-view="live"]').click();
  await q('.exec-button').click();
  assert.equal(await q('.exec-list li button b').last().textContent(),'L49');
  await screen('calls');
  await q('.exec-list li button').nth(3).click();
  await phase('see');assert.deepEqual(await state(),reading);
  await q('.pcp-command').click();await phase('step',1);
  const first=await state();
  assert.notEqual(first.disc,initial.disc);
  assert.equal(first.rgb,initial.rgb);
  assert.equal(first.camera,'0');
  assert.equal(first.location,'evaluate.py L40');
  assert.equal(first.source,'env.step(action)');
  assert.equal(first.row,'step');
  assert.equal(first.complete,'false');
  await fits();
  if(!zh)assert.deepEqual(await q('.pcp-lines [data-line="61"][data-key="cost"] code').allTextContents(),
    ['cost(B,p)','cost(B,u)']);
  await q('.pcp-call').click();await phase('wait',1);
  assert.equal((await state()).camera,'1');
  assert.notEqual((await state()).rgb,initial.rgb);
  await q('.pcp-history input').evaluate((el,k)=>{el.value=k;el.dispatchEvent(new Event('input'))},first.current);
  assert.deepEqual(await state(),first);
  await q('.speed select').selectOption('slow');
  await q('.toggle').click();await phase('wait',1);await q('.toggle').click();
  const pause=await state();await p.waitForTimeout(430);
  assert.deepEqual(await state(),pause);
  await q('.speed select').selectOption('finish');await q('.toggle').click();
  await p.waitForSelector('.pcp[data-complete="true"]');
  const end=await state();
  assert.equal(end.success,'true');
  assert.equal(end.issued,zh?'7':'33');
  assert.equal(end.row,'step');
  await screen('result');await fits();
  await q('.toggle').click();await q('.toggle').click();
  assert.equal((await state()).complete,'false');
  await q('.reset').click();await phase('reset');
  assert.deepEqual(await state(),initial);
  await p.locator('.check-toggle').click();
  await p.waitForSelector('#run-checks:not([hidden])');
  assert.match(await p.locator('#run-checks').textContent(),/621/);
  await p.locator('.check-toggle').click();
  await q('.seed select').selectOption('1144');
  await p.waitForSelector('.pcp[data-seed="1144"][data-event="reset"]');
  await q('.pcp-next').click();await p.waitForSelector('.pcp[data-seed="1145"][data-event="reset"]');
  assert.equal(new URL(p.url()).searchParams.get('pushSeed'),'1145');
  for(const width of zh?[320,375,390,426,680]:[821,960,1110,1440]){
    await p.setViewportSize({width,height:805});await fits();
  }
  if(!zh){
    await q('.enlarge').click();
    await q('.pt-method').selectOption('pixel');
    await p.waitForSelector('.pcp.expanded[data-event="check_actions"]');
    const back=await state();
    assert.equal(back.seed,'1145');
    assert.equal(await q('.seed option').count(),550);
    assert.equal(new URL(p.url()).searchParams.has('pushPolicy'),false);
    assert.equal(await p.locator('#run-checks').getAttribute('data-method'),'pixel/README.md');
    assert.ok(await p.locator('.lab-note .notes').isVisible());
    await q('.pt-method').selectOption('2032');
    await p.waitForSelector('.pcp.expanded[data-seed="1145"][data-event="reset"]');
    assert.equal(new URL(p.url()).searchParams.get('pushPolicy'),'2032');
    await q('.enlarge').click();
  }
  await p.evaluate(()=>{location.hash='rps'});
  await p.waitForFunction(()=>!new URL(location.href).searchParams.has('pushPolicy'));
  assert.equal(new URL(p.url()).searchParams.has('pushSeed'),false);
  assert.deepEqual(errors,[]);
  console.log(zh?'zh':'en',seed,'ok',end.issued,end.score);
  await p.close();
}
try{await run(false);await run(true)}finally{await browser.close()}
