// At each real Step, read both the listing and the output of the canvas, plot
// or Three.js scene. The listeners below do not replace model or solver code.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {uVal,yVal} from '../../docs/lab/tanks/measurements.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--renderer-process-limit=1','--enable-unsafe-swiftshader','--num-raster-threads=1']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const q=s=>page.locator(s);
  await page.addInitScript(()=>{
    window.writes=[];
    const context=CanvasRenderingContext2D.prototype,draw=context.fillText;
    context.fillText=function(value,...args){
      if(this.canvas.matches('.d-display')&&this.fillStyle==='#ff6538')writes.push(String(value));
      return draw.call(this,value,...args);
    };
    window.stepOnce=()=>{
      const el=s=>document.querySelector(s);
      window.writes=[];
      const button=el('.bench .step');
      if(!button||button.disabled)throw Error('No Step button');
      button.click();
      const line=Number(el('.listing .on .statement b').textContent)-1;
      const op=el('.exec-list li:last-child button');
      if(!op||op.firstChild.textContent!=='L'+(line+1))throw Error('Listing and call disagree at '+line);
      return {line,call:op.querySelector('code').textContent,value:op.querySelector('output').textContent};
    };
  });
  async function visit(id,query=''){
    await page.goto('about:blank');
    await page.goto(new URL('?calls=1&'+query+'#'+id,base).href,{waitUntil:'domcontentloaded'});
    await q('.exec-bar[data-cycle="0"] .exec-button[aria-expanded="true"]').waitFor({timeout:60000});
  }
  for(const [size,expected] of [
    [154,['','∂y','∂²y','X·∂²y','iFFT','iFFT','key','W']],
    [147,['','∂y','∂²y','X·∂²y','iFFT','iFFT','key','W']],
    [130,['','r','Shift','Align','Edges','dx·dy','sin','key','W']],
    [128,['','r','Shift','Align','Edges','dx·dy','sin','key','W']],
    ...[79,80,85,86].map(n=>[n,['X',...Array.from({length:9},(_,i)=>(i+1)+'/9'),'√X','Re g','Im Z','Re A','sin','key','W',...(n===86?['','f′']:[])]]),
    [78,['X',...Array.from({length:7},(_,i)=>(i+1)+'/7'),'√X','Re g','Im Z','Re A','sin','key','W']],
    [96,['','Edges','dy.T','D·A','B','5×5×3','sin','key','W']]
  ]){
    await visit('mnist','model='+size);
    for(let i=0;i<expected.length+2;i++){
      const step=await page.evaluate(()=>{
        const state=stepOnce(),canvas=document.querySelector('.d-display');
        return {...state,drawn:writes,band:Number(canvas.dataset.line),desc:canvas.ariaLabel};
      });
      const count=size===78?7:size<=86?9:1;
      const row=i===0?0:Math.max(1,i-count+1);
      assert.equal(step.line,row);assert.equal(step.band,row);
      if(size<=86&&i>0&&i<=count)assert.match(step.call,/addPairs/);
      if(expected[i])assert.ok(step.drawn.includes(expected[i]),size+' '+i+' '+step.drawn);
      if(i<expected.length+1)assert.match(step.desc,/prediction —/);
      else assert.ok(step.desc.endsWith(step.value.match(/\d(?=\]?$)/)[0]));
      if(size===86&&row===10)assert.match(step.call,/addFeedback/);
      if(i===expected.length||size===86&&row===9)assert.match(step.call,size<=86?/vote ×10/:/row.reduce ×10/);
    }
    console.log('MNIST',size,'visible features, key, weights and prediction');
  }
  const canvas=q('.d-display');
  await q('.d-mode').click();
  const bounds=await canvas.boundingBox();
  await page.mouse.move(bounds.x+bounds.width*.21,bounds.y+bounds.height*.42);
  await page.mouse.down();
  assert.equal(await q('.exec-bar').getAttribute('data-operations'),'0');
  await page.mouse.move(bounds.x+bounds.width*.24,bounds.y+bounds.height*.54);
  await page.mouse.up();
  await q('.exec-bar[data-cycle="1"]').waitFor();
  await page.mouse.down();
  assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'0');
  await page.mouse.up();
  await visit('commands');
  for(let i=0;i<13;i++){
    const step=await page.evaluate(()=>{
      const s=stepOnce(),root=document.querySelector('.sc-signal');
      return {...s,id:Number(root.dataset.plot),phase:Number(root.dataset.line),
        guess:document.querySelector('.sc-deck div:last-child strong').textContent};
    });
    assert.equal(step.phase,i);assert.equal(step.id,Math.min(7,Math.max(0,i-3)));
    if(i<12)assert.equal(step.guess,'…');
    else assert.ok(step.value.includes(step.guess));
    if(i===7)assert.match(step.call,/classify › center.*classify › append_peak_features › Math.max/);
    if(i===9)assert.match(step.call,/pow ×2196/);
  }
  // The example named Silence contains quiet background noise. Reach the
  // true constant branch with PCM zeros under the original WAV header.
  const flat=await page.evaluate(async()=>{
    const buf=new Uint8Array(await (await fetch('./lab/commands/yes.wav')).arrayBuffer());
    buf.fill(0,44);
    return [...buf];
  });
  await q('.sc-player input[type=file]').setInputFiles({name:'flat.wav',mimeType:'audio/wav',buffer:Buffer.from(flat)});
  await q('.sc-deck strong[title="flat.wav"]').waitFor();
  for(const line of [0,1,2,12]){
    const s=await page.evaluate(()=>stepOnce());
    assert.equal(s.line,line);assert.equal(await q('.sc-signal').getAttribute('data-plot'),'0');
  }
  console.log('Speech graph and flat branch');
  await visit('langid');
  await q('.li-controls').first().waitFor();
  await q('.bench textarea').fill('汉한');
  for(let i=0;i<5;i++)await page.evaluate(()=>stepOnce());
  await q('.li-scores button').nth(19).click();
  assert.match(await q('.li-caption span').innerText(),/Inspecting/);
  for(let i=0;i<100;i++){
    const s=await page.evaluate(()=>{
      const op=stepOnce(),el=s=>document.querySelector(s);
      return {...op,leader:el('.li-scores button.leader small')?.textContent,focus:el('.li-scores button.seen small')?.textContent,
        marks:[...document.querySelectorAll('.li-text mark')].map(m=>m.textContent).join('')};
    });
    if(s.line===5){
      assert.equal(s.focus,s.value.split(' ')[0]);
      if(s.focus==='zh')assert.equal(s.marks,'汉');
      if(s.focus==='ko')assert.equal(s.marks,'한');
    }
    if(s.line===8){assert.equal(s.value,'zh');assert.equal(s.leader,'zh');break}
    assert.ok(i<99);
  }
  console.log('Language live spans and tied counts');
  await visit('tanks');
  await page.evaluate(async()=>{
    const T=await import('./lab/vendor/three.module.min.js');
    const render=T.Scene.prototype.onBeforeRender;
    T.Scene.prototype.onBeforeRender=function(...args){
      this.traverse(o=>{
        if(o.position.x===1.106&&o.position.z===.022)window.estimate=o;
        if(o.position.x===-1.102&&o.position.z===0)window.sensor=o;
      });
      return render.apply(this,args);
    };
  });
  for(let i=0;i<26;i++){
    const state=await page.evaluate(()=>{
      const op=stepOnce(),root=document.querySelector('.hp-tanks');
      return {...op,values:[...root.querySelectorAll('output')].map(x=>x.textContent),
        index:Number(root.querySelector('input').value),sensor:window.sensor?.position.y,
        estimate:window.estimate?.visible?window.estimate.position.y:null};
    });
    if(i===1)assert.match(state.call,/unpack › half ×40/);
    if(i<4)continue;
    const k=i<23?50:51;
    assert.equal(state.index,k);
    assert.equal(state.values[0],uVal[k].toFixed(3)+' V');
    assert.equal(state.values[1],yVal[k].toFixed(3)+' V');
    if(state.sensor!==undefined)assert.equal(state.sensor,.919+.191*yVal[k]);
    if(state.line===7){assert.deepEqual(state.values.slice(2),['—','—']);assert.equal(state.estimate,null)}
    if(state.line===8){
      assert.ok(Math.abs(state.estimate-(.919+.191*parseFloat(state.value)))<1e-5);
      assert.ok(Math.abs(parseFloat(state.values[2])-parseFloat(state.value))<.0006);
    }
  }
  console.log('Tanks input, sensor, readout, estimate, RK4 phases');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
