import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {launch,base,arg} from './tools.mjs';
const artifact=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const {sha256:pins}=artifact('source.json'),measured=artifact('checks.json');
const prefix='CyberAgent/tools/physics/',sha=data=>createHash('sha256').update(data).digest('hex');
const out=arg('--screens');
const browser=await launch(),page=await browser.newPage({viewport:{width:1360,height:1024},reducedMotion:'reduce'});
const errors=[],done=[];
const bench=page.locator('.bench:has(.cy-controls)'),q=s=>bench.locator(s);
const click=s=>q(s).click(),select=(s,v)=>q(s).selectOption(v);
const wait=async fn=>page.waitForFunction(fn,null,{timeout:30000});
const state=()=>page.evaluate(()=>{const {line,done,time,trace,cyber:c}=window.live;
  return {line,done,time,ops:trace.ops,step:c.step,move:c.move,trial:c.trial,issued:c.issued,
    turns:c.turns,contacts:c.contacts,passed:c.passed,result:c.result,python:c.python}});
const save=async id=>{if(out)await bench.screenshot({path:join(out,id+'.png')})};
const shot=async()=>sha(await q('canvas.robot-view').evaluate(canvas=>canvas.toDataURL()));
const sync=async()=>{
  const s=await state();
  const index=await bench.evaluate(b=>Array.from(b.querySelectorAll('.listing .statement')).findIndex(el=>el.parentNode.classList.contains('on')));
  assert.equal(index,s.line);
  if(s.line!==-1)assert.equal(s.line,s.ops.at(-1).line);
  assert.equal(await q('.elapsed').textContent(),s.time);
  return s;
};
async function ready(){
  await q('select.cy-joint:enabled').waitFor({timeout:40000});
  await wait(()=>!!window.live?.cyber);
  if(await page.locator('.bench.playing').count())await click('.toggle');
  await page.waitForTimeout(120);
  await page.evaluate(()=>{
    const {meshes,shapes}=window.initial;
    if(Object.keys(meshes).length!==24||shapes.filter(o=>o.type===7).length!==24||shapes.some(o=>o.name.endsWith('_col')))throw Error('Visual mesh mismatch');
    for(const key of ['piece_geom','piece_band','piece_mark'])if(!shapes.some(o=>o.name===key))throw Error('No '+key);
  });
}
async function reset(){
  const serial=await page.evaluate(()=>window.turn);
  await click('.reset');
  await page.waitForFunction(n=>window.turn>n&&window.live.line===-1,serial);
  const s=await sync();
  assert.equal(s.step,0);assert.equal(s.done,false);assert.equal(s.issued,0);
}
async function next(){
  const serial=await page.evaluate(()=>window.turn);
  await click('.step');await page.waitForFunction(n=>window.turn>n,serial);
  return sync();
}
async function checkTable(radians){
  const errors=await page.evaluate(radians=>{
    const s=window.live.cyber,info=window.initial.cyber.info;
    const b=JSON.parse(info.controller).bytes.match(/../g).map(x=>parseInt(x,16));
    const rows=[...document.querySelectorAll('.cy-matrix tbody tr')];
    const errors=[];
    if(rows.length!==21)errors.push('21 joints');
    rows.forEach((row,i)=>{
      const f=x=>x.toFixed(3);
      const values=[b[i],b[i+21],b[i+42]];
      const want=radians?[f(info.lo[i]+b[i]/255*(info.hi[i]-info.lo[i])),...values.slice(1).map(x=>f((x-128)/127*.5))]:values.map(String);
      want.push(f(s.ctrl[i]),f(s.q[i]));
      const got=Array.from(row.querySelectorAll('td'),v=>v.textContent);
      if(JSON.stringify(want)!==JSON.stringify(got))errors.push([i,want,got]);
    });
    return errors;
  },radians);
  assert.deepEqual(errors,[]);
}
async function finish(move,trial='rest'){
  const ref=measured.cases.find(x=>x.move===move&&x.trial===trial);
  await click('.pool-finish');
  await wait(()=>window.live?.done&&document.querySelector('.pool-finish')?.hidden);
  const s=await sync();
  assert.equal(s.step,ref.steps);assert.equal(s.passed,ref.passed);
  assert.ok(Math.abs(s.result.turns-ref.result.turns)<1e-10);
  assert.equal(await q('.cy-diff').isVisible(),ref.nativePassed!==s.passed);
  await click('.cy-report');
  const vals=await q('.cy-result tbody tr:first-child td').allTextContents();
  assert.equal(vals[0],s.result.turns.toFixed(4));
  assert.ok(Math.abs(Number(vals[1])+ref.delta.turns-s.result.turns)<.000051);
  assert.equal(await q('.cy-report').getAttribute('aria-pressed'),'true');
  await save(move+'-'+trial+'-test');
  await click('.cy-close');
  done.push([move,trial,s.step,s.result.turns]);
  console.log('finished',...done.at(-1));
}

async function layouts(lang){
  const widths=[320,360,390,450,500,560,645,720,820,821,860,930,1010,1070,1130,1220,1360,1540];
  for(const width of widths){
    await page.setViewportSize({width,height:998});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const overlaps=await bench.evaluate(box=>{
      const controls='.stage-head strong,.hand-modes button,.elapsed,.cy-controls>*,.cy-angles,.home,.pool-finish,.cy-touch,.measure>span';
      const stage=box.querySelector('.stage').getBoundingClientRect();
      const rects=Array.from(box.querySelectorAll(controls),e=>({name:e.className||e.innerText,r:e.getBoundingClientRect()})).filter(x=>x.r.width>0);
      const bad=[];
      rects.forEach(({name,r},i)=>{
        if(r.left<stage.left-1||r.right>stage.right+1)bad.push([name,'outside']);
        for(const {name:k,r:a} of rects.slice(i+1)){
          if(Math.min(r.right,a.right)-Math.max(r.left,a.left)>1&&Math.min(r.bottom,a.bottom)-Math.max(r.top,a.top)>1)bad.push([name,k]);
        }
      });
      return bad;
    });
    assert.deepEqual(overlaps,[],lang+width+' '+JSON.stringify(overlaps));
    if([320,390,1360].includes(width))await save(lang+width);
  }
  const surrounding=await page.evaluate(async lang=>{
    const {handControls}=await import('./lab/wuji/controls.js');
    const stage=document.createElement('div');
    stage.style.cssText='position:absolute;top:-200px;left:0;height:50px';
    stage.className='stage';document.body.append(stage);
    const failures=[];
    try{
      const t=(en,zh)=>lang==='zh'?zh:en;
      for(const id of ['ball','wuji','dexcuber','dex-keypoints','cyberdex']){
        const config=handControls(id,new URLSearchParams(),t,()=>'<svg></svg>');
        stage.innerHTML='<div class="stage-head"><strong>'+window.labCases[id][2]+'</strong>'+config.head+'<span class="elapsed">100.000 s</span></div>';
        for(const w of [277,290,320,380,410,481,482,533,550,600,625,626,650,716]){
          stage.style.width=w+'px';
          const rects=Array.from(stage.querySelectorAll('.hand-modes button,strong,.elapsed'),x=>x.getBoundingClientRect()).filter(r=>r.width>0);
          if(rects.some(r=>r.left < -1||r.right>w+1))failures.push([id,w,'outside']);
          if(rects.some((r,i)=>rects.slice(i+1).some(a=>Math.min(a.right,r.right)-Math.max(a.left,r.left)>1&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>1)))failures.push([id,w,'overlap']);
        }
      }
    }finally{stage.remove()}
    return failures;
  },lang);
  assert.deepEqual(surrounding,[]);
  console.log('layouts',lang,widths.length,'and 70 family headers');
}
try{
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message));
  // Observe posts from the real worker without replacing messages or primitives.
  await page.addInitScript(()=>{
    const WorkerClass=window.Worker;
    window.turn=0;
    window.Worker=class extends WorkerClass{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(!s.cyber)return;
          if(s.start)window.initial=s;
          window.live=s;window.turn++;
        });
      }
    };
  });
  await page.goto(base+'#cyberdex');await ready();
  assert.equal(await page.locator('.lab-tabs a[href="#cyberdex"]').count(),0);
  assert.equal(await q('[data-hand=cyberdex]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.lab-tabs a[href="#ball"][aria-current]').count(),1);
  await reset();const start=await shot();
  await click('.cy-inspect');await checkTable(false);await click('.cy-close');
  for(let line=0;line<9;line++){
    const s=await next();
    assert.equal(s.line,line);
    assert.equal(s.step,line<5?0:1);
    assert.equal(s.issued,line<4?0:1);
    if(line===3||line===4)assert.equal(await shot(),start);
    if(line===5)assert.notEqual(await shot(),start);
    if(line===6)assert.ok(s.ops.at(-1).calls.some(c=>c.path.endsWith('rotation › mj_objectVelocity')));
  }
  await click('[data-version=raw]');
  const source=await q('.compact').evaluate(x=>x.firstChild.data);
  assert.equal(sha(source),pins[prefix+'inhand.py']);
  const stepped=await next();
  assert.equal(stepped.python,232);
  const line=await page.evaluate(()=>[...CSS.highlights.get('cy-line')][0].toString());
  assert.equal(line,source.split('\n')[231]);
  await save('raw');
  await click('[data-version=guide]');await q('.guide-text').waitFor();
  await click('[data-version=trace]');
  await click('.toggle');await wait(()=>window.live.cyber.step>300);await click('.toggle');
  await page.waitForTimeout(170);
  const live=await sync();
  assert.ok(live.step>300&&live.ops.some(op=>op.line===5));
  await page.waitForTimeout(170);assert.equal((await state()).step,live.step);
  const previous=await shot();
  await click('.cy-inspect');await checkTable(false);await save('bytes');
  await click('[data-cy-tab=radians]');await checkTable(true);
  await click('[data-cy-tab=files]');
  for(const [key,path]of [['controller','cyberdex/inhand/spin.json'],['rig','rig.py'],['xml','cyberdex/right.xml']]){
    await select('.cy-file',key);
    assert.equal(sha(await q('.cy-files pre').textContent()),pins[prefix+path]);
  }
  await click('.cy-tab[data-cy-tab=bytes]');await click('[data-joint="6"]');
  assert.equal(await q('select.cy-joint').inputValue(),'6');
  assert.notEqual(await shot(),previous);
  await layouts('en');
  await finish('spin');
  for(const move of ['cube','roll','knob']){
    await select('.cy-move',move);await ready();
    await reset();assert.equal((await state()).move,move);
    await finish(move);await save(move);
  }
  await page.goto(base+'?lang=zh&dexTrial=grow--3#cyberdex');await ready();await reset();
  await layouts('zh');await finish('spin','grow--3');await save('disagreement');
  for(const trial of ['mu-0.4','tilt-10-fingertips','start-3']){
    await select('.cy-trial',trial);await ready();await reset();await finish('spin',trial);
  }
  await click('[data-hand=pinky]');await page.waitForURL(url=>url.hash==='#wuji');
  const nextURL=new URL(page.url());
  assert.equal(nextURL.hash,'#wuji');assert.equal(nextURL.searchParams.has('dexTrial'),false);
  assert.equal(nextURL.searchParams.has('dexMove'),false);
  assert.deepEqual(errors,[]);
  console.log('UI checks',browser.version(),done.length,'conditions');
}finally{await browser.close()}
