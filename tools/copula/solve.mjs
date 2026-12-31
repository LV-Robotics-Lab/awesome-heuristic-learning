// End-to-end checks on the gallery page. Observe the worker without writing
// to its state. The 53 numerical checks live in ../solve/.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {mkdir,readFile} from 'node:fs/promises';
import {solved,rotate} from '../../docs/lab/solve/original/facelets.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4292/', out=process.env.SNAPSHOTS;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const changes=[],errors=[];
  const page=await browser.newPage({viewport:{width:1400,height:945},reducedMotion:'reduce'});
  page.setDefaultTimeout(23000);
  const q=sel=>page.locator(sel).first();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{
    if(r.status()>=400&&/lab\/(copula|solve)\//.test(r.url()))errors.push(r.url());
    if(r.url().includes('mujoco.bin'))changes.push(new URL(r.url()).pathname);
  });
  await page.addInitScript(()=>{
    const Worker=window.Worker;
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(s.error)window.problem=s.error;
          if(s.stickers)window.live=s;
        });
      }
    };
  });
  const shot=async tag=>{
    if(out)await q('.bench').screenshot({path:out+'/'+tag+'.png',animations:'disabled'});
  };
  async function ready(layout){
    await page.waitForFunction(k=>window.problem||(
      window.live?.layout===k&&window.live.start&&document.querySelector('.six-face .step:enabled')&&
      document.querySelector('.cube-net')?.dataset.stickers===window.live.stickers),layout);
    assert.equal(await page.evaluate(()=>window.problem),undefined);
    assert.equal(await q('.table-layout').inputValue(),String(layout));
    assert.equal(await q('.table-source').inputValue(),'jepa-copula');
    assert.equal(await q('.table-task').inputValue(),'shuffle');
    assert.equal(await page.locator('.cube-net i').count(),54);
    assert.notEqual(await q('.program-size').innerText(),'5,081 B');
  }
  async function checkFrame(){
    const info=await page.evaluate(()=>{
      const s=window.live,q=x=>document.querySelector(x);
      const sel=q('.on .statement code');
      const boxes=[...document.querySelectorAll('.stage-head select,.stage-head .elapsed,.table-actions button,.home,.table-status,.cube-net')]
        .filter(i=>i.offsetWidth).map(i=>i.getBoundingClientRect());
      const stage=q('.stage').getBoundingClientRect();
      const overlap=boxes.some((a,i)=>a.left<stage.left-.5||a.right>stage.right+.5||
        boxes.slice(i+1).some(b=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+.6&&
          Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.6));
      const node=q('.robot-view'),gl=node.getContext('webgl2');
      const rgba=new Uint8Array(node.width*node.height*4);
      gl.readPixels(0,0,node.width,node.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      let colors=0,arm=0;
      for(let i=0;i<rgba.length;i+=4){
        const [r,g,b]=[rgba[i],rgba[i+1],rgba[i+2]];
        if(Math.max(r,g,b)>120&&Math.max(r,g,b)-Math.min(r,g,b)>80)colors++;
        if(r>166&&g>166&&b>166)arm++;
      }
      return {overlap,arm,colors,same:s.stickers===q('.cube-net').dataset.stickers,
        n:Number(q('.cube-net').dataset.turn),t:s.progress,clock:q('.elapsed').innerText,time:s.time,
        line:s.line,active:sel?q('.on .statement b').innerText:'',op:s.trace.ops.at(-1)?.line,
        cycles:q('.exec-bar').dataset.cycle,seq:s.trace.seq,bodies:s.pos.length/3};
    });
    assert(!info.overlap,JSON.stringify(info));
    assert(info.arm>50&&info.colors>30,JSON.stringify(info));
    assert(info.same);assert.equal(info.n,info.t);assert.equal(info.bodies,26);
    assert.equal(info.clock.trim(),info.time.trim());
    assert.equal(Number(info.cycles),info.seq);
    if(info.line>=0){assert.equal(Number(info.active),info.line+1);assert.equal(info.op,info.line)}
  }
  async function finish(passed){
    await q('.piper-finish').click();
    await page.waitForFunction(()=>window.live?.done||window.problem);
    assert.equal(await page.evaluate(()=>window.problem),undefined);
    const x=await page.evaluate(()=>({score:window.live.score,stickers:window.live.stickers,progress:window.live.progress,
      moves:window.live.moves,net:document.querySelector('.cube-net').dataset.stickers,seed:window.live.seed,layout:window.live.layout}));
    assert.equal(x.score.passed,passed,JSON.stringify(x));
    if(passed){assert.equal(x.stickers,solved);assert.equal(x.progress,x.moves.length)}
    assert.equal(x.stickers,x.net);
    await checkFrame();
    console.log(x.layout,x.seed,x.score);
  }
  await page.goto(new URL('?task=shuffle&layout=27#jepa-copula',base).href);
  await ready(27);
  await q('.bench').scrollIntoViewIfNeeded();
  assert.equal(changes.length,1);assert(changes[0].endsWith('/solve/vendor/mujoco.bin'));
  await checkFrame();await shot('wide');
  await q('.piper-turn').click();
  await page.waitForFunction(()=>window.live?.checkpoint);
  assert.equal(await page.evaluate(()=>window.live.phase),'turn');
  await checkFrame();
  await q('.step').click();await page.waitForFunction(()=>!window.live?.checkpoint);
  await checkFrame();
  await q('.toggle').click();
  await page.waitForFunction(()=>Math.abs(window.live.offsets[window.live.active])>.48);
  await q('.toggle').click();
  await page.waitForTimeout(170);
  await checkFrame();await shot('twist');
  await q('.exec-button').click();
  assert((await page.locator('.exec-list li').count())>0);
  await q('.exec-button').click();
  await finish(true);
  await shot('released');
  await q('[data-version=raw]').click();
  for(const file of ['solve-cell.js','facelets.js','starts.js','cube-policy.js','challenge.js']){
    await q('.cube-source select').selectOption(file);
    await page.waitForFunction(name=>document.querySelector('.original-link')?.href.endsWith('/'+name)&&
      !document.querySelector('.cube-source select').disabled,file);
    const expected=await readFile(new URL('../../docs/lab/solve/original/'+file,import.meta.url),'utf8');
    assert.equal(await q('.compact').evaluate(node=>node.firstChild.nodeValue),expected);
  }
  await q('[data-version=trace]').click();assert(!await q('.cube-source').isVisible());
  await q('.reset').click();await page.waitForFunction(()=>window.live.reset&&!window.live.start);
  await checkFrame();
  assert.equal(await page.evaluate(()=>window.live.stickers),solved);
  await q('.table-layout').selectOption('29');await ready(29);
  await q('.table-layout').selectOption('28');await ready(28);
  const moves=await page.evaluate(()=>window.live.scramble);
  assert.equal(await page.evaluate(()=>window.live.stickers),moves.reduce(rotate,solved));
  await finish(true);
  await page.goto(new URL('?lang=zh&task=shuffle&layout=52#jepa-copula',base).href);
  await ready(52);
  await page.setViewportSize({width:320,height:850});await page.waitForTimeout(220);
  await checkFrame();await finish(false);await shot('fault');
  await q('.piper-edit-start').click();
  await q('.solve-pin input').check();
  const numbers=page.locator('.solve-sheet input[type=number]');
  for(const [i,n] of ['4294967295','-25','25','6'].entries())await numbers.nth(i).fill(n);
  await shot('custom');await q('.solve-sheet form button').click();await ready(0);
  assert.equal(await page.evaluate(()=>window.live.seed),4294967295);
  await checkFrame();await shot('small');
  await q('.table-task').selectOption('cube');
  await q('.table-revision').waitFor();
  for(const key of ['seed','layout','pose','mix','depth'])assert(!new URL(page.url()).searchParams.has(key));
  await q('.copula .piper-finish').waitFor();
  assert.equal(await q('.program-size').innerText(),'5,081 B');
  assert(!await q('.cube-net').count());
  assert.deepEqual(errors,[]);
  console.log('Tabletop · English & Chinese, calls, rendering, five original files, fault, setup and reset OK');
}finally{await browser.close()}
