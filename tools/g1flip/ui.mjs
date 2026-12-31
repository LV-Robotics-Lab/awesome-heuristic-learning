// Exercise the public controls. Numerical checks use the independent solver in parity.mjs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import pins from '../../docs/lab/g1flip/pins.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4176/',out]=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
const errors=[];
try{
  if(out)await mkdir(out,{recursive:true});
  const p=await browser.newPage({viewport:{width:1366,height:860},reducedMotion:'reduce'});
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(String(e)));
  const q=s=>p.locator('.bench '+s).first();
  const open=async(query)=>{
    await p.goto(new URL(query+'#g1flip',base).href);
    await q('.g1-inspect:enabled').waitFor();
    await q('.stage').scrollIntoViewIfNeeded();
  };
  async function fit(width,shot){
    await p.setViewportSize({width,height:880});
    await q('.stage').scrollIntoViewIfNeeded();
    await p.evaluate(()=>document.fonts.ready);
    const broken=await p.evaluate(()=>{
      const rect=n=>n.getBoundingClientRect();
      const nodes=[...document.querySelectorAll('.bench .stage-head>*:not([hidden]),.bench .g1-inspect,.bench .pool-finish,.bench .home,.bench .measure>span')].filter(n=>rect(n).width&&rect(n).height);
      const errors=[];
      for(const [i,n] of nodes.entries()){
        const a=rect(n);
        if(a.left<-.5||a.right>innerWidth+.5)errors.push('overflow '+n.className);
        for(const o of nodes.slice(i+1)){
          const b=rect(o);
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&
             Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5)
            errors.push('overlap '+n.className+' and '+o.className);
        }
      }
      return errors;
    });
    assert.deepEqual(broken,[],shot);
    if(out)await p.locator('.bench').first().screenshot({path:out+'/'+shot+'.png'});
  }
  async function stopAtEvent(turns){
    await q('.g1-inspect:enabled').click();
    await q('.g1-inspect:enabled').waitFor();
    assert.equal(await p.locator('.g1-sole i.lit').count(),0);
    const call=await q('.exec-bar').textContent();
    const line=await q('.listing .on').textContent();
    if(turns===1){
      assert.match(line,/predict/);
      assert.match(call,/FlipController\.update.*predict.*mj_step\(trial\).*319/);
      assert.match(await q('.g1-air').textContent(),/409 ms/);
      assert.equal(await q('.elapsed').textContent(),'1.402 s');
    }else{
      assert.match(line,/fly\(/);
      assert.doesNotMatch(call,/predict|trial/);
    }
    console.log('paused',turns,call);
  }
  async function end(turns,ms){
    await q('.pool-finish').click();
    await q('.g1-inspect:enabled').waitFor();
    assert.match(await q('.measure').textContent(),/Stable|站稳/);
    assert.equal(await q('.elapsed').textContent(),(ms/1000).toFixed(3)+' s');
    const readings=await q('.g1-air').textContent();
    const angles=[...readings.matchAll(/(\d+\.\d+)°/g)].map(m=>Number(m[1]));
    assert.equal(angles.length,2);
    assert(angles.every(a=>turns===1?a>260&&a<360:a>=turns*360));
    assert((await p.locator('.g1-sole i.lit').count())>=4);
    assert.match(await q('.listing .on').textContent(),/completed/);
    console.log('finished',turns,readings.replaceAll('\n',' / '));
  }
  await open('?turns=1');
  assert.equal(await q('.g1-skill').inputValue(),'1');
  assert.equal(await q('.speed select').inputValue(),'0.5');
  await q('.step').click();
  await q('.listing .on').waitFor();
  assert.match(await q('.listing .on').textContent(),/sense/);
  await stopAtEvent(1);
  await fit(1366,'landing-plan');
  await end(1,3600);
  await q('[data-version=raw]').click();
  const picker=q('.g1-files select');
  const files=await picker.locator('option').allTextContents();
  assert.equal(files.length,17);
  for(const [i,file] of files.entries()){
    await picker.selectOption(String(i));
    const key=file.replace(/\.ts$/,'');
    const text=await q('.compact').evaluate(n=>n.firstChild.nodeValue);
    assert.equal(createHash('sha256').update(text).digest('hex'),pins.files[key].digest,file);
    assert.ok((await q('.compact a').getAttribute('href')).endsWith(pins.files[key].path));
  }
  console.log(files.length,'TypeScript source files checked');
  await q('.g1-skill').selectOption('0');
  await q('.g1-key:enabled').waitFor();
  await q('.viewport').scrollIntoViewIfNeeded();
  assert.equal(new URL(p.url()).hash,'#g1walk');
  await p.keyboard.down('Shift');
  await p.keyboard.down('w');
  await q('.g1-key[data-key=UP][aria-pressed=true]').waitFor();
  await q('.g1-key[data-key=SHIFT][aria-pressed=true]').waitFor();
  await p.waitForFunction(()=>parseFloat(document.querySelector('.g1-command')?.textContent.slice(1))>1,null,{timeout:8000});
  await p.keyboard.up('w');
  await p.keyboard.up('Shift');
  for(const [letter,key] of [['a','LEFT'],['s','DOWN'],['d','RIGHT']]){
    await p.keyboard.down(letter);
    assert.equal(await q('.g1-key[data-key='+key+']').getAttribute('aria-pressed'),'true');
    await p.keyboard.up(letter);
  }
  await fit(320,'walk-phone');
  await q('.g1-skill').selectOption('2');
  await q('.g1-inspect:enabled').waitFor();
  await stopAtEvent(2);
  await fit(320,'double-phone');
  await fit(1270,'double');
  await end(2,4000);
  await q('.reset').click();
  await p.waitForFunction(()=>document.querySelector('.bench .elapsed')?.textContent==='0.000 s');
  assert.equal(await q('.g1-air').textContent(),'');
  await open('?lang=zh&turns=3&hold=1');
  await q('.g1-floor').selectOption('4');
  await q('.g1-inspect:enabled').waitFor();
  const params=new URL(p.url()).searchParams;
  assert.deepEqual(['turns','ground','hold'].map(k=>params.get(k)),['3','4','1']);
  await stopAtEvent(3);
  await fit(390,'triple-phone');
  await end(3,9500);
  assert.match(await q('.g1-air').textContent(),/骨盆 1080\.41°/);
  await fit(320,'landing-phone');
  await fit(1366,'landing');
  assert.deepEqual(errors,[]);
  console.log('G1 controls OK',new URL(base).host,browser.version());
}finally{await browser.close()}
