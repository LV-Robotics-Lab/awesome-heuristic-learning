// Independent worker, renderer and inspector check against a local site.
// Usage: HP_BROWSER=chrome node tools/wuji/browser.mjs http://127.0.0.1:4348/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4348/');
const pictures=process.env.WUJI_PICTURES;
if(pictures)await mkdir(pictures,{recursive:true});
const refs=JSON.parse(await readFile(new URL('native.json',import.meta.url),'utf8'));
const errors=[];
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const testUrl=new URL('wuji-worker-test.html',base);
await page.route(testUrl.href,r=>r.fulfill({status:200,contentType:'text/html',body:
  '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="./style.css">'+
  '<link rel="stylesheet" href="./lab/lab.css"><link rel="stylesheet" href="./lab/trace.css">'+
  '<style>main{width:min(100% - 24px,1320px);margin:20px auto}#wrapper .bench{grid-template-rows:calc(var(--stage) + 100px)}'+
  '@media(max-width:820px){#wrapper .bench{display:block}#wrapper .stage{height:380px}#wrapper .editor{height:440px}}</style>'+
  '<main id="wrapper"><div class="bench"><section class="stage"><div class="stage-head"><strong></strong><span class="elapsed"></span></div>'+
  '<div class="viewport"></div><div class="measure"></div></section><section class="editor"><div class="editor-head">Wuji Hand 2.1</div>'+
  '<div class="scrollcode"><div class="guide-text" hidden></div><div class="listing"></div></div><div class="watch"></div></section></div></main>'}));
try{
  await page.goto(testUrl.href);
  await page.evaluate(async()=>{
    const [{studio},{annotations},menu]=await Promise.all([
      import('./lab/studio.js'),import('./lab/inspect.js'),import('./lab/wuji/menu.js')
    ]);
    window.catalog={entries:[]};
    const q=s=>document.querySelector(s);
    let worker,stage,annotate,rows,state;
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
    }
    window.show=async (name,zh)=>{
      if(worker){worker.terminate();stage.destroy()}
      worker=new Worker('./lab/worker.js',{type:'module'});
      const t=(a,b)=>zh?b:a;
      document.documentElement.lang=zh?'zh-CN':'en';
      const seed=menu.defaultSeed(name);
      const initial=await send('start',{id:'wuji',zh,options:{wuji:name,seed}});
      stage=studio(q('.viewport'),'wuji',initial);
      q('.stage-head strong').textContent=name+' · '+menu.seedLabel(name,seed,t);
      q('.listing').replaceChildren();
      rows=initial.lines.map((line,i)=>{
        const r=document.createElement('div');
        r.innerHTML='<button class="statement"><b>'+(i+1)+'</b><code></code></button>';
        r.querySelector('code').textContent=line;q('.listing').append(r);
        return r;
      });
      annotate=annotations('wuji',initial,t,q('.guide-text'),rows);
      paint(initial);
      const start=q('canvas').toDataURL();
      const n=name==='pinky'||name==='clock'?7:9;
      for(let i=0;i<n;i++)state=await send('advance',{mode:1,seconds:.1});
      if(name==='pinky'){
        state=await send('advance',{mode:1,seconds:.01001});
        await send('step');
        state=await send('step');
      }
      paint(state);
      return {
        calls:state.trace.ops.at(-1)?.calls,reading:state.reading,lines:rows.length,
        shapes:initial.shapes.length,meshes:Object.keys(initial.meshes).length,
        raw:initial.raw.length,changed:start!==q('canvas').toDataURL(),
        seed:initial.wujiSeed,bytes:document.querySelectorAll('.target-group').length,choices:menu.matchedStarts(name,t)
      };
    };
    window.inspectTable=()=>{
      const i=rows.findIndex(r=>r.querySelector('code').textContent.startsWith('packed ='));
      annotate(state,false,i);
      rows[i].scrollIntoView({block:'start'});
      const el=q('.joint select');el.value='byte';el.onchange();
      const text=q('.payload').textContent;
      const result={rows:text.split('\n').length,all:text.split('\n').slice(1).flatMap(x=>x.trim().split(/ +/).slice(1)).length,
        active:q('.target-group .target-active')?document.querySelectorAll('.target-group .target-active').length:0};
      return result;
    };
    window.finishTrial=async seed=>{
      if(seed!=null)await send('reset',{seed});
      const result=await send('finish');
      paint(result);
      const {clientWidth:w,scrollWidth:s}=q('.measure');
      return {result:result.result,seed:result.wujiSeed,done:result.done,trace:result.trace.seq,time:result.time,
        overflow:s-w,pageWidth:document.documentElement.scrollWidth};
    };
    window.layout=()=>{
      const {clientWidth:w,scrollWidth:s}=q('.measure');
      const canvas=q('canvas');
      const gl=canvas.getContext('webgl2');
      const rgba=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      let occupied=0;
      for(let i=3;i<rgba.length;i+=4)if(rgba[i])occupied++;
      return {occupied,width:document.documentElement.scrollWidth,overflow:s-w};
    };
  });
  for(const [name,zh,size] of [['pinky',false,208],['clock',true,144],['paced',false,218],['lite',true,171]]){
    const balls=name==='pinky'||name==='clock';
    await page.setViewportSize({width:1440,height:940});
    const state=await page.evaluate(([n,zh])=>window.show(n,zh),[name,zh]);
    assert.equal(state.raw,size);assert.ok(state.changed);assert.equal(state.bytes,20);
    assert.equal(state.shapes,balls?24:23);assert.equal(state.meshes,balls?22:23);
    if(name==='pinky'){
      assert.equal(state.reading.mcp,.256);
      assert.equal(state.reading.dip,-.38);
      assert.equal(state.reading.jump,true);
      assert.ok(state.calls.some(c=>c.path==='tick › p › Pinky.__getitem__ › sample'));
    }
    for(const width of [1440,375,320]){
      await page.setViewportSize({width,height:940});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const layout=await page.evaluate(()=>window.layout());
      assert.ok(layout.occupied>3500,JSON.stringify(layout));
      assert.ok(layout.width<=width+1&&layout.overflow<=1,name+' '+width+' '+JSON.stringify(layout));
      if(pictures)await page.locator('.bench').screenshot({path:pictures+'/'+name+'-'+width+'.png'});
    }
    const table=await page.evaluate(()=>window.inspectTable());
    assert.equal(table.rows,21);assert.equal(table.all,balls?80:120);assert.equal(table.active,20);
    if(pictures)await page.locator('.editor').screenshot({path:pictures+'/'+name+'-bytes.png'});
    let trials=0;
    for(const {seed} of state.choices){
      const run=await page.evaluate(seed=>window.finishTrial(seed),seed===state.seed?null:seed);
      assert.equal(run.seed,seed);assert.equal(run.done,true);
      assert.equal(run.trace,balls?30000:300);
      assert.ok(run.overflow<=1&&run.pageWidth<=321,JSON.stringify(run));
      const expected=refs.find(r=>r.name===name&&r.seed===seed).result;
      for(const [k,v] of Object.entries(expected)){
        if(typeof v==='number')assert.ok(Math.abs(v-run.result[k])<=1e-10,name+' '+seed+' '+k);
        else assert.equal(run.result[k],v,name+' '+seed+' '+k);
      }
      trials++;
    }
    console.log(name,state.raw,'bytes',trials,'complete runs',state.lines,'lines');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
