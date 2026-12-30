// End-to-end checks on the page. The interpreter, worker and Three.js scene
// are the shipping modules. Test gestures never assign a simulated position.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const site=new URL(process.argv[2]||'http://127.0.0.1:4198/');
const id=process.env.CHENG?'jepa999':'code2jepa';
const pics=process.env.CONTACT_PICTURES,errors=[];
if(pics)mkdirSync(pics,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1','--disable-background-timer-throttling']});
const page=await browser.newPage({viewport:{width:1400,height:930},reducedMotion:'reduce'});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',msg=>{if(msg.type()==='error')console.warn(msg.text().slice(0,180))});
await page.addInitScript(()=>{
  const Native=window.Worker;
  window.Worker=class extends Native{
    constructor(...args){
      super(...args);
      if(!String(args[0]).includes('lab/worker.js'))return;
      window.labWorker=this;window.packet=null;window.series=0;
      this.addEventListener('message',e=>{
        if(e.data.start)window.initial=e.data;
        window.packet=e.data;window.series++;
      });
    }
  };
});
const at=sel=>page.locator('.contact-case '+sel);
const wait=async()=>{
  await page.waitForFunction(()=>window.packet?.error||window.packet?.start&&document.querySelector('.contact-case canvas.robot-view'),null,{timeout:60000});
  const err=await page.evaluate(()=>window.packet.error);assert.ok(!err,err);
  await at('.step:not([disabled])').waitFor();
};
async function snap(task,label,full=false){
  if(pics)await page.locator(full?'.contact-case':'.contact-case .stage').screenshot({path:pics+'/'+id+'-'+task+'-'+label+'.png'});
}
async function paintCheck(){
  await page.evaluate(()=>new Promise(requestAnimationFrame));
  const state=await page.evaluate(()=>{
    const p=window.packet,I=window.initial;
    const on=Array.from(document.querySelector('.contact-case .listing').children).findIndex(r=>r.classList.contains('on'));
    const bits=Object.values(I.cell.ids),groups=window.matrices.slice(-bits.length);
    let max=0;
    for(const [j,i] of bits.entries()){
      const matrix=groups[j];
      if(!matrix)throw Error('Missing scene body');
      for(let r=0;r<3;r++){
        max=Math.max(max,Math.abs(matrix[12+r]-p.pos[3*i+r]));
        for(let c=0;c<3;c++)max=Math.max(max,Math.abs(matrix[4*c+r]-p.rot[9*i+3*r+c]));
      }
    }
    return {on,line:p.line,tick:p.commandTick,time:p.time,pose:[...p.pos,...p.rot],max,trace:p.trace,
      pending:p.pending,active:p.active,score:p.score,python:p.python,op:p.values[p.line],label:document.querySelector('.contact-case .table-status').textContent};
  });
  assert.equal(state.on,state.line);
  if(id==='jepa999'&&state.active?.name){
    const check=await page.evaluate(()=>{
      const a=window.packet.active;
      return [window.initial.raw.split('\n')[a.line-1].slice(a.start,a.end),document.querySelector('.contact-case .contact-path')?.textContent];
    });
    assert.ok(check[1]?.includes(check[0]),'Missing active callback '+JSON.stringify(check));
  }
  assert.ok(state.max<1e-7,'Rendered matrix differs from worker pose '+state.max);
  return state;
}
async function watch(){
  await page.evaluate(async()=>{
    const T=await import('./lab/vendor/three.module.min.js');
    if(!window.matrices){
      window.matrices=[];
      const next=T.Group.prototype.updateMatrixWorld;
      T.Group.prototype.updateMatrixWorld=function(force){
        if(!this.matrixAutoUpdate&&this.parent?.isScene){
          window.matrices.push(this.matrix.elements.slice());
          if(window.matrices.length>600)window.matrices.splice(0,300);
        }
        return next.call(this,force);
      };
    }
  });
}
async function run(action){
  const seq=await page.evaluate(()=>window.series);
  if(typeof action==='string')await at(action).click();
  else await page.evaluate(msg=>window.labWorker.postMessage(msg),action);
  await page.waitForFunction(seq=>window.series>seq,seq,{timeout:45000});
  const err=await page.evaluate(()=>window.packet.error);assert.ok(!err,err);
  return paintCheck();
}
async function advance(n){
  let state;
  while(n>0){
    const next=Math.min(n,70);
    state=await run({action:'advance',seconds:next*.02+.00000001,mode:'1'});
    n-=next;
  }
  return state;
}
async function open(task){
  const url=new URL(site);url.hash=id;url.searchParams.set('task',task);url.searchParams.set('lang',task==='bud'?'zh':'en');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await wait();await watch();
  const source=await page.evaluate(()=>window.initial.raw);
  assert.equal(Buffer.byteLength(source),id==='code2jepa'?3517:999);
  const ready=await run('.reset');
  assert.equal(ready.tick,0);assert.equal(ready.line,-1);
}
async function checkWidths(task){
  for(const width of [320,375,836,1360]){
    await page.setViewportSize({width,height:930});
    const result=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const root=document.querySelector('.contact-case'),$=q=>root.querySelector(q);
      const frame=$('.viewport').getBoundingClientRect(),last=$('.table-actions').getBoundingClientRect(),home=$('.home').getBoundingClientRect();
      const over=['.stage-head','.table-actions','.measure'].map(q=>$(q).scrollWidth-$(q).clientWidth);
      resolve({width:window.innerWidth,over,right:frame.right-last.right,space:home.left-last.right,
        canvas:[$('canvas.robot-view').width,$('canvas.robot-view').height]});
    }))));
    console.log('Layout',result);
    await snap(task,width);
    assert.ok(result.over.every(x=>x<2)&&result.space>=0&&result.right>=0&&result.canvas.every(x=>x>120));
  }
}
try{
  for(const task of ['push','letters','marker','bud','cube']){
    await open(task);await snap(task,'start',task==='push');
    const keys=await page.evaluate(()=>window.initial.lines);
    let p=await paintCheck();
    for(let i=0;i<14&&p.tick<1;i++){
      const before=p;
      p=await run('.step');
      if(p.time===before.time)assert.deepEqual(before.pose,p.pose);
      else assert.match(keys[p.line],/mj_step/);
      if(p.python?.kind==='act'&&id==='code2jepa'&&keys[p.line].includes('act(')){
        await at('.contact-py').click();
        assert.ok(await page.evaluate(()=>CSS.highlights.get('contact-lines')?.size>0));
        assert.equal(await page.evaluate(()=>document.querySelector('.contact-case .compact').firstChild.data===window.initial.raw),true);
        await at('.contact-py').click();
      }
    }
    assert.equal(p.tick,1);
    await run('.reset');
    if(id==='jepa999'){
      const href=new URL(await page.locator('.contact-probe').getAttribute('href'));
      assert.equal(href.hash,'#jepa999');assert.equal(href.searchParams.get('fixture'),'probe');
      assert.equal(href.searchParams.get('lang'),task==='bud'?'zh':'en');
      assert.equal(href.searchParams.get('task'),task);
      p=await advance(24);
      const before=p.pose;
      p=await run('.step');
      assert.equal(p.active?.name,'C');assert.ok(p.python.lines.includes(5));
      assert.deepEqual(before,p.pose);
      p=await run('.step');assert.match(keys[p.line],/geometry/);
      assert.deepEqual(before,p.pose);
      p=await run('.step');assert.match(keys[p.line],/scan/);
      assert.deepEqual(before,p.pose);
      p=await run('.step');assert.match(keys[p.line],/resume/);
      assert.equal(p.active?.name,'m');assert.deepEqual(before,p.pose);
      const invoked=p.trace.ops.at(-1).calls.map(c=>c.path);
      assert.equal(invoked.some(path=>path.endsWith('sklearn.cluster.dbscan')),['push','letters'].includes(task));
      await at('.contact-py').click();
      const marks=await page.evaluate(()=>({
        green:[...CSS.highlights.get('contact-lines')].map(r=>r.toString()),
        amber:[...CSS.highlights.get('contact-wait')].map(r=>r.toString())
      }));
      assert.equal(marks.green.some(l=>l.includes('dbscan(')),['push','letters'].includes(task));
      assert.ok(marks.amber[0]?.startsWith('m('));
      await at('.contact-py').click();await run('.reset');
    }
    const frames=id==='code2jepa'?{push:[16,30,78,121,290],letters:[68,107,570],cube:[70,155,188],bud:[122,398,528],marker:[105,161,372]}:
      {push:[29,53,78,110],letters:[95,190],cube:[75,102,126],bud:[85,187,278,291,300],marker:[71,103,123,156]};
    let prev=0;
    for(const n of frames[task]){
      p=await advance(n-prev);prev=n;
      assert.equal(p.tick,n);
      if(id==='jepa999'){
        if(task==='cube'&&n===75)assert.deepEqual([p.active.name,p.active.line],['A',6]);
        if(task==='bud'&&n===291)assert.deepEqual([p.active.name,p.active.line],['m',23]);
        if(task==='marker'&&n===103)assert.deepEqual([p.active.name,p.active.line],['m',21]);
        if(task==='push'&&n===78)assert.deepEqual([p.active.name,p.active.line],['G',20]);
      }
      if(task==='push'&&id==='code2jepa'&&n===30)assert.equal(p.active.n,16);
      if(task==='push'&&id==='code2jepa'&&n===290)assert.equal(p.active.line,76);
      await snap(task,n,n===30||n===155||n===53||n===102);
      if(id==='jepa999'&&task==='push'&&n===53){
        await at('.contact-cloud').click();await snap(task,'cloud');
        assert.ok(await at('.contact-depth').isVisible());
        assert.match(await at('.contact-depth span').innerText(),/0.94 s/);
        await at('.contact-cloud').click();
        await at('.contact-py').click();
        await snap(task,'python',true);
        const waiting=await page.evaluate(()=>[...CSS.highlights.get('contact-wait')].map(r=>r.toString()));
        assert.deepEqual(waiting,['m(c,v,a)']);
        assert.equal(await page.evaluate(()=>document.querySelector('.contact-case .compact').firstChild.data===window.initial.raw),true);
        await at('.contact-py').click();
      }
    }
    p=await run('.contact-finish');assert.ok(p.score);
    console.log(task,'final',p.score.reason,p.score.ticks,p.score.placed,p.score.hinge);
    await snap(task,'end');
    if(task==='push'){
      await run('.reset');await checkWidths(task);
      p=await run('.contact-kick');assert.ok(p.pending);
      p=await advance(3);assert.ok(!p.pending);
      await run('.reset');await at('.toggle').click();
      await page.waitForFunction(()=>window.packet?.commandTick>=6);
      await at('.toggle').click();
      await page.waitForTimeout(120);
      p=await paintCheck();await page.waitForTimeout(160);
      assert.deepEqual((await paintCheck()).pose,p.pose);
      await at('.contact-offset').click();
      await at('.contact-slider input').first().fill('9');
      await at('.contact-buttons button').last().click();
      await page.waitForFunction(()=>window.initial?.cell?.offset[0]===9);await wait();
      await at('.table-layout').selectOption('3');
      await page.waitForFunction(()=>window.initial?.cell?.seed===3);await wait();
      assert.deepEqual(await page.evaluate(()=>window.initial.cell.offset),[0,0]);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Worker poses, line stepping, playback, pause, source, reset, push and layout controls verified.');
}finally{await browser.close()}
