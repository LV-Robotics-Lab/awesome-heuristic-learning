// End-to-end Chrome check. Serve docs/ and pass its base URL as the first argument.
// The runner and application run unchanged. This test only observes worker messages.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {source} from '../../docs/lab/g1recover/original.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const site=new URL(process.argv[2]||'http://127.0.0.1:4305/').href;
const configs=[
  {mode:'supine'},{mode:'prone'},{mode:'walk'},
  {mode:'push',trial:17,dv:1.2},{mode:'omni',trial:32}
];
const baseline=readFileSync(new URL('./chrome.csv',import.meta.url),'utf8').trim().split('\n').slice(1)
  .map(x=>x.split(','));
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-background-networking','--renderer-process-limit=1','--enable-unsafe-swiftshader']});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1350,height:910},reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.url().startsWith(site+'lab/')&&r.status()>=400)errors.push(r.url())});
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}));
  await page.goto(new URL('lab/calls.js',site).href);

  // Exercise every yield, including both rates, impulse timing, branches and
  // the exact order of the two controllers during the torque handover.
  const reference=await page.evaluate(async({site,configs})=>{
    const module=path=>import(site+'lab/'+path+'.js');
    const [{Runner},{load},{explain},{default:init}]=await Promise.all(
      ['runner','g1recover/index','g1recover/notes','vendor/mj42/init'].map(module));
    const r=await fetch(site+'lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const ref={};
    for(const options of configs){
      const {mode}=options;
      const task=await load({mj,options,signal:new AbortController().signal});
      const runner=new Runner(task),d=task.data,render=new mj.MjData(task.model);
      const keys=[...explain(mode,false).keys.keys()];
      const counts=Object.fromEntries(keys.map(k=>[k,0]));
      const check=(ok,msg)=>{if(!ok)throw Error(mode+' '+task.time()+' '+msg)};
      const positions=()=>{
        render.qpos.set(d.qpos);mj.mj_fwdPosition(task.model,render);task.renderExtras(render);
        const {recovery:u}=task.detail();
        return {pos:Array.from(Float32Array.from(render.xpos)),rot:Array.from(Float32Array.from(render.xmat)),
          mask:u.mask,other:u.other,steps:u.steps,seq:runner.sequence,line:runner.event?.line??-1};
      };
      const initial=positions();
      let checkpoint=null,lastPose=d.qpos.slice(),steps=0,applied=false;
      let cost=0,events=0;
      while(!runner.done){
        runner.step();
        if(runner.done)break;
        const op=runner.ops.at(-1),key=keys[op.line],calls=op.calls||[];
        const called=name=>calls.filter(c=>c.path.endsWith(' › '+name)).reduce((n,c)=>n+c.n,0);
        const advanced=key==='step'||key==='hold';
        check(op.owner.startsWith('tick › advance'),'unknown owner');
        check(op.line===runner.event.line&&op.value===runner.event.value,'visit differs from event');
        check(!/undefined|NaN|Infinity/.test(op.value),'invalid measurement');
        check(called('mj_step')===Number(advanced),'unreported physics transition');
        check(called('ctrl.set')===Number(key==='apply'),'unreported torque assignment');
        if(key==='apply')applied=true;
        if(key==='step'){check(applied,'no controller call');applied=false}
        if(advanced){
          steps++;
          check(d.qpos.some((x,i)=>x!==lastPose[i]),'stale pose at physics transition');
          lastPose.set(d.qpos);
        }else check(d.qpos.every((x,i)=>x===lastPose[i]),'unexpected pose change');
        check(Math.abs(d.time-steps*.002)<1e-9,'solver clock');
        if(key==='legs')check(called('blend')===6&&called('legTorques')===1,'hip feedback count');
        if(key==='targets')check(called('legAngles')===1,'leg targets');
        if(key==='arms')check(called('upperBody')===1,'upper body');
        if(key==='mix'){
          const order=runner.ops.map(x=>keys[x.line]).join(',');
          check(order==='align,heading,attitude,phase,targets,legs,arms,stand,mix','handover '+order);
        }
        if(key==='impulse')check(steps===(counts.impulse===0?1250:2500),'push timing');
        counts[key]++;events++;cost+=runner.hold;
        if(!checkpoint&&task.checkpoint())checkpoint=positions();
      }
      const final=positions(),summary=task.report();
      check(Object.values(counts).every(n=>n>0),'unreached line '+JSON.stringify(counts));
      check(checkpoint&&summary.passed,'checkpoint or verdict');
      check(counts.step===counts.apply&&counts.apply===runner.count&&counts.end===1,'command count');
      check(counts.hold===counts.step-(mode==='supine'?1450:0),'odd-step holds');
      check(counts.step+counts.hold===steps&&summary.steps===steps,'transition count');
      check(Math.abs(cost-steps*.002)<1e-8,'wall time allocation');
      if(counts.detect)check(counts.detect===1&&counts.mix===25&&counts.kneel===375,'stage count');
      if(mode==='supine')check(counts.damp===225&&counts.roll===1225,'roll schedule');
      if(mode==='push')check(counts.impulse===2,'push count');
      runner.reset();
      check(JSON.stringify(initial)===JSON.stringify(positions()),'reset differs');
      ref[mode]={initial,checkpoint,final,events,summary};
      render.delete();task.close();
    }
    return ref;
  },{site,configs});
  for(const {mode,trial,dv} of configs){
    const row=baseline.find(r=>r[1]===mode&&(!trial||+r[3]===trial)&&(!dv||+r[2]===dv));
    assert(row);
    const {summary,events}=reference[mode];
    assert.equal(summary.steps,+row[4]);assert.equal(summary.updates,+row[5]);
    assert.equal(Number(summary.passed),+row[7]);
    summary.end.forEach((x,i)=>assert(Math.abs(x-row[13+i])<.05));
    console.log(mode,events,'line events and',summary.steps,'physics transitions checked');
  }
  // Observe the site's real dedicated worker, including data sent to Three.js.
  await page.addInitScript(()=>{
    window.g1frames=0;
    class Observer extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(!s.recovery)return;
          window.g1frames++;
          window.g1state=s;
        });
      }
    }
    window.Worker=Observer;
  });
  const q=x=>page.locator(x).first();
  const snap=async()=>page.evaluate(()=>{
    const s=window.g1state,r=s.recovery;
    return {pos:Array.from(s.pos),rot:Array.from(s.rot),mask:r.mask,other:r.other,steps:r.steps,
      seq:s.trace.seq,line:s.line};
  });
  const sync=async()=>page.evaluate(()=>{
    const s=window.g1state,$=x=>document.querySelector('.bench '+x);
    const fail=msg=>{throw Error(msg+' at '+s.time)};
    if($('.elapsed').textContent!==s.time)fail('clock');
    const dots=[...document.querySelectorAll('.g1-sole i')];
    if(dots.some((el,i)=>el.classList.contains('lit')!==!!(s.recovery.mask&(1<<i))))fail('feet');
    if(!$('.robot-view')?.width)fail('canvas');
    if($('.exec-bar').dataset.operations!==String(s.trace.ops.length))fail('call count');
    if(s.line>=0){
      if(+$('.listing .on .statement b')?.textContent!==s.line+1)fail('line');
      if($('.watch output').textContent!==s.values[s.line])fail('value');
      if(s.trace.ops.at(-1).line!==s.line)fail('active operation');
    }else if($('.listing .on'))fail('stale line');
    if(document.documentElement.scrollWidth>innerWidth+1)fail('horizontal overflow');
    const selectors=['.g1-inspect','.pool-finish','.home','.g1-skill','.g1-dv','.g1-trial','.elapsed'];
    const boxes=selectors.map(x=>$(x)?.getBoundingClientRect()).filter(b=>b?.width);
    for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
        fail('overlapping controls');
  });
  const act=async selector=>{
    const n=await page.evaluate(()=>window.g1frames);
    await q(selector).click();await page.waitForFunction(n=>window.g1frames>n,n);
    await q('.g1-inspect:enabled').waitFor();
  };
  const ready=async mode=>{
    await page.waitForFunction(m=>window.g1state?.recovery?.mode===m&&window.g1state.start,mode);
    await q('.g1-inspect:enabled').waitFor();
    await sync();
  };
  for(const [i,{mode,dv,trial}] of configs.entries()){
    const url=new URL(site);
    const zh=i%2===1;
    url.searchParams.set('lang',zh?'zh':'en');
    if(i)url.searchParams.set('mode',mode);
    if(dv)url.searchParams.set('dv',dv);
    if(trial)url.searchParams.set('trial',trial);
    url.hash='zero-nn-g1';
    const size=i===3?{width:320,height:800}:i===4?{width:375,height:850}:{width:1330,height:900};
    await page.setViewportSize(size);
    await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready(mode);
    const {initial,checkpoint,final}=reference[mode];
    assert.deepEqual(await snap(),initial);
    assert.equal(await q('.g1-skill').inputValue(),String(4+i));
    await act('.step');await sync();
    assert.equal((await snap()).steps,0);
    await q('[data-version="guide"]').click();
    assert(await q('.bench').evaluate(el=>el.classList.contains('explaining')));
    await q('[data-version="raw"]').click();
    const files=q('.g1-files select');
    const names=await files.locator('option').allTextContents();
    assert.equal(names.length,Object.keys(source).length);
    for(const name of i===0?names:names.slice(0,1)){
      await files.selectOption({label:name});
      const raw=await q('.compact').evaluate(el=>el.firstChild.textContent);
      const path=Object.keys(source).find(p=>p===name||p==='g1_hl/'+name);
      assert.equal(raw,source[path]);
      assert((await q('.compact a').getAttribute('href')).endsWith('/'+path));
      assert.equal(await q('.watch output').textContent(),name.endsWith('.xml')?'MJCF':name.endsWith('.json')?'JSON':'Python · NumPy');
    }
    await q('[data-version="trace"]').click();
    await act('.g1-inspect');await sync();
    assert.deepEqual(await snap(),checkpoint);
    await q('.exec-button').click();
    const dom=await page.locator('.exec-list ol button').evaluateAll(rows=>rows.map(b=>[b.children[0].textContent,b.lastChild.textContent]));
    assert.deepEqual(dom,await page.evaluate(()=>window.g1state.trace.ops.map(op=>['L'+(op.line+1),op.value])));
    await q('.exec-button').click();
    await act('.step');await sync();
    if(i===0){
      await q('.toggle').click();
      await page.waitForFunction(k=>window.g1state.recovery.steps>k+10,checkpoint.steps);
      await q('.toggle').click();await page.waitForTimeout(200);await sync();
      const paused=await snap();
      await page.waitForTimeout(160);assert.deepEqual(await snap(),paused);
    }
    await act('.pool-finish');await sync();assert.deepEqual(await snap(),final);
    assert.equal(await q('.g1-outcome').textContent().then(v=>v.endsWith(zh?'通过':'Passed')),true);
    await act('.reset');await sync();assert.deepEqual(await snap(),initial);
    console.log(mode,'worker, pose, calls, source picker and controls OK');
  }
  await q('.g1-skill').selectOption('7');await ready('push');
  await q('.g1-dv').selectOption('0.8');await q('.g1-inspect:enabled').waitFor();
  await q('.g1-trial').selectOption('64');await q('.g1-inspect:enabled').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('trial'),'64');
  assert.equal(new URL(page.url()).searchParams.get('dv'),'0.8');
  await q('.g1-skill').selectOption('4');await ready('supine');
  for(const key of ['mode','dv','trial'])assert(!new URL(page.url()).searchParams.has(key));
  assert.deepEqual(errors,[]);
  console.log('Passed all five G1 scenes in Chrome',browser.version());
}finally{await browser.close()}
