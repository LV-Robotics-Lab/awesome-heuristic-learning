// node tools/jepa-trace/frames.mjs http://127.0.0.1:8000/ [id ...]
// Observe the real worker and rendered page. This test does not supply any poses,
// camera bytes, action values or expected verdicts to the simulation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,...requested]=process.argv.slice(2);
const defaults=['jepa2265','jepa1593','jepa4948','jepa-jiufeng','demoparty',
  'myjepa','jepa-fivecpu','jepa4868','jepa999','code2jepa','jepa-copula','fivedemos'];

function observe(){
  const Native=window.Worker,q=s=>document.querySelector(s);
  const log=window.audit={renders:0,poses:0,photos:0,bytes:0,frames:0,resets:0,
    terminals:0,changes:0,advances:0,issues:[]};
  let grouped,ids,previous;
  const fail=msg=>{throw Error(msg)};
  function frame(s){
    if(s.error)fail(s.error);
    if(!s.trace)return;
    if(s.start){
      grouped=!!(s.cell||s.copula);
      ids=s.cell?Object.values(s.cell.ids):s.copula?Array.from({length:s.copula.bodies},(_,i)=>i):
        s.shapes.filter(x=>x.type>=2&&x.type<=7).map(x=>x.i);
      if(!ids.length)fail('No scene objects');
      return;
    }
    if(!window.renderedScene)return;
    log.frames++;
    const objects=window.renderedScene.children.filter(m=>!m.matrixAutoUpdate&&(grouped?m.isGroup:m.isMesh));
    if(objects.length!==ids.length)fail('Expected '+ids.length+' objects, found '+objects.length);
    let moved=false;
    for(const [k,i] of ids.entries()){
      const matrix=objects[k].matrixWorld.elements;
      for(let r=0;r<3;r++)for(let c=0;c<4;c++){
        const ref=c===3?s.pos[3*i+r]:s.rot[9*i+3*r+c];
        if(!Number.isFinite(ref)||matrix[c*4+r]!==ref)
          fail('Rendered transform disagrees with worker at '+i+' ['+r+','+c+']');
        if(previous&&c===3&&previous[3*i+r]!==ref)moved=true;
      }
      log.poses++;
    }
    if(moved&&!s.reset)log.changes++;
    previous=s.pos;
    if(q('.elapsed').textContent!==s.time)fail('Simulation time');
    const fields=[...document.querySelectorAll('.measure span')];
    if(fields.length!==s.readout.length)fail('Readout length');
    for(const [k,[label,value]] of s.readout.entries()){
      if(fields[k].firstChild.textContent!==String(label)||fields[k].lastChild.textContent!==String(value))
        fail('Readout '+k);
    }
    const rows=[...q('.listing').children];
    if(rows.findIndex(x=>x.classList.contains('on'))!==s.line)fail('Highlighted statement');
    const last=s.trace.ops.at(-1);
    if(last){
      if(s.line!==last.line||q('.watch output').textContent!==last.value)
        fail('Value on active statement');
    }else if(s.line!==-1||q('.watch output').textContent)fail('Leaked statement on reset');
    const p=s.paired||s.piper||s.robot5||s.yam;
    const rgb=p?.pixels||s.five?.rgb||s.five?.wrist||s.myjepa?.frame?.rgb;
    const camera=q('.piper-camera,.mj-photo,.five-camera');
    if(camera&&s.reset&&!camera.hidden)fail('Stale camera on reset');
    if(rgb){
      if(!camera||camera.hidden)fail('Missing current camera');
      const canvas=camera.querySelector('canvas'),{width:w,height:h}=canvas;
      if(rgb.length!==w*h*3)fail('Camera dimensions');
      const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data;
      for(let i=0,k=0;i<rgb.length;i+=3,k+=4){
        if(rgb[i]!==rgba[k]||rgb[i+1]!==rgba[k+1]||rgb[i+2]!==rgba[k+2]||rgba[k+3]!==255)
          fail('Camera mismatch at RGB byte '+i);
      }
      log.photos++;log.bytes+=rgb.length;
    }
    if(s.reset){
      if(s.done||s.line!==-1||s.trace.seq||s.trace.ops.length)fail('Invalid reset');
      log.resets++;
    }else if(s.done)log.terminals++;
    else if(s.trace.complete)log.advances++;
  }
  window.Worker=class extends Native {
    constructor(...args){
      super(...args);
      // main.js installs its paint listener during the same synchronous call.
      // Register afterwards so this check sees the rendered state.
      queueMicrotask(()=>this.addEventListener('message',({data})=>{
        if(log.issues.length)return;
        try{frame(data)}catch(e){log.issues.push(String(e))}
      }));
    }
  };
}
async function capture(module){
  const {Scene}=await import(module);
  const original=Scene.prototype.updateMatrixWorld;
  Scene.prototype.updateMatrixWorld=function(...args){
    const ret=original.apply(this,args);
    window.renderedScene=this;
    window.audit.renders++;
    return ret;
  };
}

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
try{
  console.error('Chrome',browser.version());
  for(const [i,query] of (requested.length?requested:defaults).entries()){
    const [id,params='']=query.split('?');
    const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:i%2?390:1250,height:900}});
    page.setDefaultTimeout(75000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // On a cold cache the worker may be ready well before the renderer.
    // Hold only the visual module, never the policy or the simulator.
    let resume,meshRequested,requestedMesh=false;
    if(id==='jepa-copula'){
      const gate=new Promise(done=>{resume=done});
      meshRequested=new Promise(resolve=>{
        page.route('**/copula/appearance.js*',async route=>{
          requestedMesh=true;resolve();
          await gate;
          await route.continue();
        }).catch(e=>errors.push(String(e)));
      });
    }
    await page.addInitScript(observe);
    await page.goto(base+'?'+params+'&lang='+(i%2?'zh':'en')+'#'+id,{waitUntil:'domcontentloaded'});
    const btn=s=>page.locator('.bench '+s);
    const snapshot=()=>page.evaluate(()=>window.audit);
    const wait=async (key,n)=>{
      await page.waitForFunction(([k,j])=>window.audit.issues.length||window.audit[k]>=j,[key,n]);
      const report=await snapshot();
      assert.deepEqual(report.issues,[],id+' '+report.issues.join(', '));
    };
    if(meshRequested){
      try{
        await Promise.race([meshRequested,page.waitForTimeout(30000)]);
        assert.ok(requestedMesh,id+' did not request its visual module');
        await btn('.lab-loading').filter({hasText:/meshes|机械臂模型/}).waitFor({timeout:5000});
        assert.ok(await btn('.step').isDisabled(),id+' advanced without meshes');
        assert.ok(await btn('.reset').isDisabled(),id+' reset before meshes');
      }finally{resume()}
    }
    await btn('.step:enabled').waitFor();
    if(await btn('.toggle').evaluate(b=>b.closest('.bench').classList.contains('playing')))
      await btn('.toggle').click();
    await page.evaluate(capture,new URL('lab/vendor/three.module.min.js',base).href);
    await btn('.reset').click();
    await wait('resets',1);
    for(let k=0;k<8;k++){
      const {frames}=await snapshot();
      await btn('.step').click();
      await wait('frames',frames+1);
    }
    const stepped=await snapshot();
    await btn('.speed select').selectOption('2');
    await btn('.toggle').click();
    await wait('changes',stepped.changes+3);
    await btn('.toggle').click();
    await page.waitForTimeout(220);
    const paused=await snapshot();
    await page.waitForTimeout(280);
    assert.equal((await snapshot()).frames,paused.frames,id+' advanced after pause');
    if(await btn('.pool-finish').count()){
      await btn('.pool-finish').click();
      await wait('terminals',1);
      assert.ok(await btn('.step').isDisabled(),id+' active after completion');
      await btn('.toggle').click();
      await wait('resets',2);
      await btn('.toggle').click();
    }else{
      await btn('.reset').click();
      await wait('resets',2);
    }
    const result=await snapshot();
    assert.ok(result.frames>=13&&result.poses>0&&result.changes>=stepped.changes+3,id);
    assert.deepEqual(result.issues,[],id+' '+result.issues.join(', '));
    if(!['code2jepa','jepa999','jepa-copula','fivedemos'].includes(id))
      assert.ok(result.photos>0,id+' no camera frame checked');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({id,...result}));
    await page.close();
  }
}finally{await browser.close()}
