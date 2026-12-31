// Run the traced UI, then the exact same module on all 10,000 test images.
// The independent labels and NumPy predictions stay in Node.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const base=process.env.SITE||'http://127.0.0.1:4292/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--disable-gpu']});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1440,height:914},reducedMotion:'no-preference'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(53000);
  const q=s=>p.locator('.bench '+s);
  const ui=async(lang,width)=>{
    await p.setViewportSize({width,height:914});
    await p.goto(base+'?lang='+lang+'&model=154&kernel=table#mnist',{waitUntil:'domcontentloaded'});
    const display=q('.d-display'),kernel=q('.d-kernel');
    await display.waitFor();
    assert.equal(await kernel.inputValue(),'table');
    await p.waitForFunction(()=>/^K ([1-9]|[1-4]\d|5[0-6])\//.test(document.querySelector('.d-display').ariaDescription));
    await q('.toggle').click();
    const at=await display.getAttribute('aria-description');
    await p.waitForTimeout(160);
    assert.equal(at,await display.getAttribute('aria-description'));
    await q('.step').click();
    await q('[data-version=guide]').click();
    assert.match(await q('.guide-text').innerText(),/47,040/);
    await q('[data-version=raw]').click();
    assert.equal(await q('.compact a[href*="mattn/go-neo-mnist"]').count(),1);
    await q('[data-version=trace]').click();
    await q('.toggle').click();
    await p.waitForFunction(()=>document.querySelector('.d-display').ariaDescription.endsWith('28/28'));
    await p.waitForFunction(()=>document.querySelector('.measure').innerText.trim().endsWith('7'));
    await q('.d-next').click();
    await p.waitForFunction(()=>document.querySelector('.d-display').ariaDescription.startsWith('K 57/57'));
    await q('.d-model button').nth(1).click();
    assert(await kernel.isHidden());
    assert.equal(new URL(p.url()).searchParams.get('kernel'),null);
    await q('.d-model button').first().click();
    await kernel.selectOption('fft');
    assert.match(await q('.listing').innerText(),/irfftn/);
    await kernel.selectOption('table');
    assert.match(await q('.listing').innerText(),/add_ink/);
    await q('.d-mode').click();
    const box=await display.boundingBox();
    await p.mouse.move(box.x+box.width*.22,box.y+box.height*.32);
    await p.mouse.down();
    await p.mouse.move(box.x+box.width*.22,box.y+box.height*.61,{steps:12});
    await p.mouse.up();
    await p.waitForFunction(()=>document.querySelector('.d-display').ariaDescription.endsWith('28/28'));
    await p.waitForFunction(()=>/\d$/.test(document.querySelector('.d-display').ariaLabel));
    const over=await p.evaluate(()=>[...document.querySelectorAll('.bench .stage-head,.bench .measure,.d-tools,.d-model,.bench .editor-head,.bench .tools')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className));
    assert.deepEqual(over,[]);
    console.log({width,lang,paused:at,hand:await display.getAttribute('aria-label')});
  };
  await ui('en',1440);
  await ui('zh',375);
  if(process.argv[2]){
    const read=(f,d)=>{
      const b=readFileSync(join(process.argv[2],'testdata',f));
      assert.equal(createHash('sha256').update(b).digest('hex'),d);
      return b;
    };
    const images=gunzipSync(read('t10k-images-idx3-ubyte.gz','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6')).subarray(16);
    const expected=read('numpy_pred.bin','acb4d3bee83103f9416531a1b8737912e84c85a869e3886db05356c930c6eae4');
    const labels=gunzipSync(read('t10k-labels-idx1-ubyte.gz','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6')).subarray(8);
    const result=await p.evaluate(async encoded=>{
      const module=performance.getEntriesByType('resource').find(r=>r.name.includes('/mnist/engine.js'));
      const {parsePrograms,infer,revision}=await import(module.name);
      const [direct]=await parsePrograms(await (await fetch('https://raw.githubusercontent.com/'+revision,{credentials:'omit'})).text());
      const data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      const program={...direct,folded:true};
      const predictions=[];
      for(let i=0;i<10000;i++){
        const state={};
        for(const _ of infer(state,program,data.subarray(i*784,(i+1)*784))){}
        predictions.push(state.prediction);
      }
      return predictions;
    },images.toString('base64'));
    assert.deepEqual(result,[...expected]);
    console.log({browser:browser.version(),agree:result.length,correct:result.filter((n,i)=>labels[i]===n).length});
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
