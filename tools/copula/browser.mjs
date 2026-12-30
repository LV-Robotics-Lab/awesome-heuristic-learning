// Serve docs over localhost. Exercise the worker, renderer, controls and inspector
// in isolation, with the same layout classes used by the Tabletop panel.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const site=new URL(process.argv[2]||'http://127.0.0.1:4348/');
const refs=JSON.parse(await readFile(new URL('native.json',import.meta.url),'utf8'));
const pictures=process.env.COPULA_PICTURES;
if(pictures)await mkdir(pictures,{recursive:true});
const errors=[];
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const harness=new URL('copula-worker-test.html',site);
await page.route(harness.href,r=>r.fulfill({status:200,contentType:'text/html',body:
  '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="./style.css">'+
  '<link rel="stylesheet" href="./lab/lab.css"><link rel="stylesheet" href="./lab/trace.css">'+
  '<link rel="stylesheet" href="./lab/fivedemos/style.css"><link rel="stylesheet" href="./lab/copula/style.css" data-copula>'+
  '<style>main{width:min(100% - 24px,1320px);margin:20px auto}#wrapper .bench{grid-template-rows:calc(var(--stage) + 100px)}'+
  '@media(max-width:820px){#wrapper .bench{display:block}#wrapper .stage{height:380px}#wrapper .editor{height:440px}}</style>'+
  '<main id="wrapper"></main>'}));
let name;
const size=width=>page.setViewportSize({width,height:940});
async function inspect(label,check=true){
  const s=await page.evaluate(()=>window.inspect());
  if(pictures)await page.locator('.stage').screenshot({path:pictures+'/'+name+'-'+label+'.png'});
  if(check){
    assert.ok(s.occupied>.025,'WebGL view is empty');
    assert.equal(s.overflow,0,JSON.stringify({label,...s}));
    assert.ok(s.gap>=0,'Camera button overlaps task controls');
  }
  return s;
}
const click=async sel=>{
  await page.locator(sel).click();
  return page.evaluate(async()=>{await window.pending;return window.inspect()});
};
try{
  await page.goto(harness.href);
  await page.evaluate(async()=>{
    const [{studio},{annotations},menu]=await Promise.all([
      import('./lab/studio.js'),import('./lab/inspect.js'),import('./lab/copula/menu.js')
    ]);
    window.catalog={entries:[]};
    const panel=document.querySelector('#wrapper'),q=s=>panel.querySelector(s);
    let worker,stage,annotate,rows,state,initial,controls,options,comparison;
    function send(action,props={}){
      return new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        worker.onerror=e=>reject(Error(e.message));
        worker.postMessage({action,...props});
      });
    }
    function paint(frame){
      state=frame;
      stage.pose(frame);
      q('.elapsed').textContent=frame.time;
      q('.measure').innerHTML=frame.readout.map(([k,v])=>'<span><small>'+k+'</small><b>'+v+'</b></span>').join('');
      rows.forEach((r,i)=>r.classList.toggle('on',i===frame.line));
      q('.watch').textContent=frame.values[frame.line]??'';
      annotate(frame,false,-1);
      controls.paint(frame);
    }
    window.run=async(action,props)=>{
      const data=await send(action,props);
      if(data.comparison){
        comparison=data.comparison;
        controls.comparison(comparison);
      }else paint(data);
    };
    window.advance=async target=>{
      const n=Math.round(target/.002);
      let next=state;
      while(next.piperStep<n&&!next.done){
        const ticks=Math.min(90,n-next.piperStep);
        next=await send('advance',{mode:'1',seconds:ticks*.002+1e-10});
      }
      paint(next);
      return window.inspect();
    };
    window.show=async (params,zh)=>{
      if(worker){worker.terminate();stage.destroy()}
      if(params!==null)history.replaceState(null,'',location.pathname+'?'+params);
      panel.innerHTML='<div class="bench"><div class="stage"><div class="stage-head"><strong>PiPER</strong><span class="elapsed"></span></div>'+
        '<div class="viewport"></div><button type="button" class="home">◎</button><div class="measure"></div></div>'+
        '<div class="editor"><div class="editor-head">PiPER<span class="program-size"></span></div>'+
        '<div class="scrollcode"><div class="guide-text" hidden></div><div class="listing"></div></div><div class="watch"></div></div></div>'+
        '<div class="lab-note"><span class="blurb"></span></div>';
      options=menu.copulaOptions(new URLSearchParams(location.search));
      const t=(a,b)=>zh?b:a;
      document.documentElement.lang=zh?'zh-CN':'en';
      comparison=null;
      controls=menu.controls({panel,options,t,reload(){window.pending=window.show(null,zh)},
        send(action){window.pending=window.run(action)}});
      worker=new Worker('./lab/worker.js',{type:'module'});
      initial=await send('start',{id:'jepa-copula',zh,options});
      stage=studio(q('.viewport'),'jepa-copula',initial);
      q('.home').onclick=stage.home;
      controls.mount();
      rows=initial.lines.map((line,i)=>{
        const r=document.createElement('div');
        r.innerHTML='<button class="statement"><b>'+(i+1)+'</b><code></code></button>';
        r.querySelector('code').textContent=line;q('.listing').append(r);
        return r;
      });
      annotate=annotations('jepa-copula',initial,t,q('.guide-text'),rows);
      paint(initial);
      await stage.ready;
      await document.fonts.ready;
      return window.inspect();
    };
    window.inspect=()=>{
      const canvas=q('canvas'),gl=canvas.getContext('webgl2');
      const rgba=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      let occupied=0;
      for(let i=3;i<rgba.length;i+=4)if(rgba[i])occupied++;
      const over=['.measure','.stage-head','.table-sheet'].map(sel=>q(sel).scrollWidth-q(sel).clientWidth);
      over.push(document.documentElement.scrollWidth-innerWidth);
      const gap=q('.home').getBoundingClientRect().left-q('.table-actions').getBoundingClientRect().right;
      return {occupied:occupied/(rgba.length/4),gap,overflow:Math.max(...over),overs:over,
        starts:q('.table-layout').options.length,visible:q('.table-status').textContent,
        task:initial.copula.task,seed:initial.copula.seed,split:initial.copula.split,
        revision:initial.copula.revision,offsets:initial.copula.shifts,
        done:state.done,score:state.score,step:state.piperStep,time:state.time,
        phase:state.phase,pos:Array.from(state.pos.slice(57)),mask:state.mask,push:state.push,
        recovered:state.recovered,pushStep:state.pushStep,trace:state.trace.seq,
        paths:state.trace.ops.flatMap(op=>(op.calls??[]).map(c=>c.path)),comparison,
        compareRows:q('.table-sheet tbody')?.rows.length??0,
        raw:new TextEncoder().encode(initial.raw).length,bodyCount:initial.copula.bodies,
        lines:rows.length,source:initial.source};
    };
  });
  console.log('Chrome',browser.version());
  const table=[['cube',false,1.62,2.4],['disturb',true,.4,.78],['pods',false,1.69,3.39],
    ['marker',true,1.62,3.21],['jepa',false,1.78,2.42]];
  for(const [task,zh,grab,place] of table){
    if(process.env.COPULA_TASK&&process.env.COPULA_TASK!==task)continue;
    name=task;
    await size(1440);
    const initial=await page.evaluate(([task,zh])=>window.show('task='+task,zh),[task,zh]);
    assert.equal(initial.raw,5081);assert.equal(initial.starts,task==='cube'?1200:task==='pods'?1001:1000);
    assert.equal(initial.trace,0);assert.equal(initial.task,task);assert.equal(initial.step,0);
    assert.equal(initial.bodyCount,task==='cube'||task==='pods'?21:task==='marker'?22:23);
    await inspect('start');
    const first=await page.evaluate(()=>window.advance(.002));
    assert.equal(first.step,1);assert.ok(first.paths.includes('tick › mj_step'));
    const path=task==='cube'?'pair':'pick';
    assert.ok(first.paths.includes('tick › Policy.step › Policy.plan › '+path+' › ik'));
    await page.evaluate(t=>window.advance(t),grab);
    const grip=await inspect('grasp');
    assert.notDeepEqual(grip.pos,initial.pos);
    if(task==='disturb')assert.equal(grip.push,'J');
    await page.evaluate(t=>window.advance(t),place);
    const target=await inspect('place');
    if(task==='disturb'){assert.equal(target.pushStep,189);assert.equal(target.recovered,true)}
    if(task==='cube'){
      assert.deepEqual(target.mask,[3,12]);
      const s=await click('.table-compare');
      assert.equal(s.compareRows,3);
      assert.deepEqual(s.comparison.map(r=>r.passed),[false,false,true]);
      assert.equal(s.step,target.step);
      assert.deepEqual(s.pos,target.pos);
      await inspect('compare');
      await size(320);
      await inspect('compare320');
      await click('.sheet-close');
      await inspect('place320');
      const before=await click('.piper-move');
      assert.equal(before.step,target.step);
      await inspect('move320');
      await click('.sheet-close');
      await size(1440);
    }
    await click('.piper-overview');
    await inspect('wide');
    await click('.piper-overview');
    const result=await click('.piper-finish');
    const ref=refs.find(r=>r.task===task&&r.revision===initial.revision&&r.seed===initial.seed&&r.shifted===(initial.split!=='standard'));
    assert.ok(result.done);assert.equal(result.score.passed,ref.result.passed);
    assert.equal(result.score.seconds,ref.result.seconds);assert.equal(result.step,ref.calls.step);
    assert.equal(result.trace,result.step);assert.ok(result.paths.includes('tick › judge'));
    await inspect('finish');
    for(const width of [900,375,320]){
      await size(width);
      await inspect('finish'+width);
    }
    await page.evaluate(()=>window.run('reset'));
    const reset=await inspect('reset320');
    assert.equal(reset.step,0);assert.equal(reset.trace,0);assert.deepEqual(reset.pos,initial.pos);
    console.log('OK',task,result.step,result.score,initial.lines+' lines');
    if(task==='pods'){
      await page.locator('.table-layout').selectOption('4872946492012544');
      await page.evaluate(async()=>{await window.pending});
      await click('.piper-finish');
      const prior=await inspect('prior320');
      assert.equal(prior.split,'historical');
      assert.equal(prior.score.passed,false);
      assert.equal(prior.score.reason,'earbud not seated');
      assert.ok(prior.score.yaw_error_deg>3.438);
      console.log('OK historical negative control',prior.score);
    }
    if(task==='cube'){
      await click('.piper-move');
      const pad=await page.locator('.piper-pad').boundingBox();
      await page.mouse.move(pad.x+pad.width*.5,pad.y+pad.height*.5);
      await page.mouse.down();
      await page.mouse.move(pad.x+pad.width*.75,pad.y+pad.height*.2,{steps:5});
      await page.mouse.up();
      const moved=await click('.piper-apply');
      assert.equal(moved.split,'custom');
      assert.ok(Math.abs(moved.offsets[0][0]-5)<.4&&Math.abs(moved.offsets[0][1]-6)<.4);
      assert.ok(Math.abs((moved.pos[0]-initial.pos[0])*1000-(moved.offsets[0][0]-initial.offsets[0][0]))<1e-4);
      assert.ok(Math.abs((moved.pos[1]-initial.pos[1])*1000-(moved.offsets[0][1]-initial.offsets[0][1]))<1e-4);
      await page.locator('.table-revision').selectOption('fixed');
      const fixed=await page.evaluate(async()=>{await window.pending;return window.inspect()});
      assert.equal(fixed.raw,5099);
      assert.deepEqual(fixed.pos,moved.pos);
      await page.locator('.table-revision').selectOption('measured');
      const measured=await page.evaluate(async()=>{await window.pending;return window.inspect()});
      assert.equal(measured.raw,5071);
      assert.deepEqual(measured.pos,moved.pos);
      await page.locator('.table-layout').selectOption(String(initial.seed));
      await page.evaluate(async()=>{await window.pending});
      await click('.piper-move');
      const restored=await click('.piper-actions button:last-child');
      assert.equal(restored.split,'development');
      assert.deepEqual(restored.pos,initial.pos);
      const end=await click('.piper-finish');
      assert.equal(end.score.passed,false);
      await inspect('measured320');
      console.log('OK XY drag, revision and plan restore',moved.offsets,end.score);
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.error(errors);
  await browser.close();
}
