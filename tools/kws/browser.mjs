// Exercise the public gallery, including timing and history. No dev-only API.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {launch} from './harness.mjs';

const docs=process.env.AHL_DOCS||fileURLToPath(new URL('../../docs/',import.meta.url));
const code=await readFile(new URL('../../docs/lab/kws/kws.py',import.meta.url),'utf8');
const {page,origin,close,errors}=await launch();
const q=selector=>page.locator(selector),at=i=>q('.kws[data-position="'+i+'"]');
const wait=i=>at(i).waitFor({timeout:5500});
const step=async i=>{await q('.kws .step').click();await wait(i)};
const finish=async()=>{await q('.kw-finish').click();await wait(28)};
const selected=()=>q('.kw-visited option:checked').textContent();
const verdict=()=>q('.kw-guess').textContent();
const version=async mode=>q('.kws [data-version="'+mode+'"]').click();
const jump=async i=>{await q('.kw-visited').selectOption(String(i-1));await wait(i)};
const shot=async name=>{
  if(process.env.KWS_SHOTS)await q('.kws').screenshot({path:resolve(process.env.KWS_SHOTS,name+'.png')});
};
function pcmWav(samples,rate=16000){
  const buf=Buffer.alloc(44+samples.length);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(rate,24);buf.writeUInt32LE(2*rate,28);
  buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);
  buf.write('data',36);buf.writeUInt32LE(samples.length,40);samples.copy(buf,44);
  return buf;
}
async function local(name,bytes,rate=16000){
  await q('.kws input[type=file]').setInputFiles({name,mimeType:'audio/wav',buffer:pcmWav(bytes,rate)});
  if(rate!==16000)return q('.kw-status').waitFor();
  await page.waitForFunction(v=>document.querySelector('.kw-recording').textContent===v,name);
  await q('.kws .step:enabled').waitFor();
  await wait(0);
  assert.equal(await verdict(),'…');
  assert.ok(!page.url().includes(name));
}
async function verification(label){
  assert.equal(await q('.check-toggle').textContent(),label);
  await q('.check-toggle').click();
  assert.match(await q('#run-checks').innerText(),label==="Verification"?/23 of the 24/:/24 段录音中的 23 段/);
  const links=await q('#run-checks a').evaluateAll(aa=>aa.map(a=>a.href));
  assert.equal(links.length,3);
  assert.ok(links.some(u=>u.endsWith('/tools/kws/README.md')));
  assert.ok(links.some(u=>u.endsWith('/tools/kws/verification.json')));
  assert.ok(await q('#run-checks').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await q('.check-toggle').press('Escape');
  assert.equal(await q('#run-checks').isVisible(),false);
}
async function fits(width){
  const overflow=await page.evaluate(()=>{
    const all=document.querySelectorAll('.kws,.kws .stage,.kws .stage-head,.kw-view,.kws .editor,.kws .editor-head,.kws .tools,.kws .measure,.kws .watch,.kw-words,.kw-files,.kw-model,.kw-guide');
    return [...all].filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>2).map(e=>[e.className,e.scrollWidth,e.clientWidth]);
  });
  assert.deepEqual(overflow,[],'Horizontal overflow at '+width+': '+JSON.stringify(overflow));
}
try{
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>console.error(e.stack));
  await page.goto(origin+'/?word=left#kws');
  await q('.kws .step:enabled').waitFor({timeout:30000});
  await wait(0);
  assert.equal(await q('.kw-recording').textContent(),'left');
  assert.equal(await verdict(),'…');
  assert.equal(await q('.lab-tabs a[href="#commands"]').count(),1);
  assert.equal(await q('.lab-tabs a[href="#kws"]').count(),0);
  const pairs=[],grads=[];
  // Each step is a new worker resume. Check the chosen expression, real calls
  // and the absence of a result even after the score matrix has been evaluated.
  for(let i=1;i<=28;i++){
    await step(i);
    assert.equal(await q('.exec-bar').getAttribute('data-operations'),String(i));
    assert.equal(await verdict(),i===28?'left':'…');
    assert.equal(await q('.kw-visited option').count(),i+1);
    assert.equal(await q('.kws .listing .on').count(),1);
    const operation=await at(i).getAttribute('data-operation');
    if(operation==='pair')pairs.push([i,await selected()]);
    if(operation==='grad')grads.push([i,await selected()]);
    if(i===8){
      await shot('aligned');
      await q('.kw-plot').press('ArrowRight');
      assert.match(await q('.kw-probe').textContent(),/mel 39 .*10 ms/);
      await q('.kw-plot').press('PageDown');
      assert.match(await q('.kw-probe').textContent(),/mel 39 .*0 ms/);
    }
    if(i===10)await shot('orientations');
    if(i===21)await shot('descriptor');
  }
  await shot('complete');
  await fits(1360);
  assert.equal(new Set(grads.map(r=>r[1])).size,3);
  assert.equal(pairs.length,4);
  assert.match(pairs[0][1],/Δf 0 .*Δt 3/);
  assert.match(pairs[3][1],/Δf -3 .*Δt 3/);
  await q('.exec-button').click();
  const calls=q('.exec-list ol button');
  assert.equal(await calls.count(),28);
  assert.match(await calls.nth(2).textContent(),/Features.logmel › rfft/);
  await calls.nth(pairs[1][0]-1).click();
  await wait(pairs[1][0]);
  assert.equal(await selected(),pairs[1][1]);
  assert.equal(await verdict(),'…');
  assert.match(await q('.kws .watch output').textContent(),/Δf 3 .*Δt 0/);
  await step(pairs[2][0]);
  assert.equal(await selected(),pairs[2][1]);
  await version('raw');
  assert.equal(await q('.kw-source').textContent(),code);
  assert.equal(await q('.kw-active').getAttribute('data-n'),'119');
  await step(pairs[3][0]);
  assert.equal(await q('.kw-active').getAttribute('data-n'),'119');
  await step(20);
  assert.equal(await q('.kw-active').getAttribute('data-n'),'120');
  await shot('source');
  await q('.kw-files [data-file=model]').click();
  await q('.kw-weight').filter({hasText:'project[0, 0]'}).waitFor();
  assert.match(await q('.kw-effect').textContent(),/Waiting/);
  await step(21);
  assert.match(await q('.kw-effect').textContent(),/d\[0\] .* × .* = /);
  await q('.kw-matrix').selectOption('weights');
  await q('.kw-weight').filter({hasText:'weights[341, 0]'}).waitFor();
  assert.match(await q('.kw-effect').textContent(),/z\[0\] × z\[0\] .*Waiting/);
  await finish();
  assert.match(await q('.kw-effect').textContent(),/ × .* = /);
  await q('.kw-index input').first().fill('58310');await q('.kw-index input').first().press('Enter');
  await q('.kw-index input').first().press('Tab');
  await q('.kw-weight').filter({hasText:'weights[58310, 0]'}).waitFor();
  assert.match(await q('.kw-effect').textContent(),/z\[339\] × z\[339\]/);
  await q('.kw-bars').press('ArrowRight');
  assert.match(await q('.kw-weight').textContent(),/weights\[58310, 1\]/);
  await shot('weights');
  // A feature row maps into the original NPZ, and editing that row points
  // the chart back to the new input. Scores map to a class column.
  await version('trace');
  await jump(21);
  await q('.kw-plot').press('Escape');
  await q('.kw-plot').press('PageDown');
  assert.equal(await q('.kw-inspect').getAttribute('title'),'project[1008, 0]');
  await q('.kw-inspect').click();
  await q('.kw-weight').filter({hasText:'project[1008, 0]'}).waitFor();
  await q('.kw-index input').first().fill('1508');
  await q('.kw-index input').first().press('Tab');
  await q('.kw-probe').filter({hasText:'[1508]'}).waitFor();
  await shot('connected');
  await jump(22);
  await q('.kw-plot').press('Escape');
  await q('.kw-plot').press('ArrowRight');
  await q('.kw-plot').press('Enter');
  await q('.kw-weight').filter({hasText:'weights[2, 0]'}).waitFor();
  await jump(23);
  await q('.kw-plot').press('Escape');
  await q('.kw-plot').press('End');
  await q('.kw-plot').press('Enter');
  await q('.kw-weight').filter({hasText:'weights[299, 0]'}).waitFor();
  await jump(28);
  await q('.kw-plot').press('Escape');
  await q('.kw-plot').press('Enter');
  await q('.kw-weight').filter({hasText:'weights[0, 4]'}).waitFor();
  assert.match(await q('.kw-weight').textContent(),/left/);
  await version('guide');
  assert.match(await q('.kw-guide').textContent(),/95.96%/);
  await version('trace');
  await q('.kws .reset').click();await wait(0);
  await q('.kws .step:enabled').waitFor();
  await q('.kws .toggle').evaluate(b=>{b.click();b.click()});
  await page.waitForTimeout(320);
  assert.equal(await q('.kws').getAttribute('data-position'),'0');
  await step(1);
  await q('.kws .speed select').selectOption('2');
  await q('.kws .toggle').click();
  await page.waitForFunction(()=>Number(document.querySelector('.kws').dataset.position)>=3);
  await q('.kws .toggle').click();
  const paused=await q('.kws').getAttribute('data-position');
  await page.waitForTimeout(410);
  assert.equal(await q('.kws').getAttribute('data-position'),paused);
  await step(Number(paused)+1);
  await finish();
  await q('.kw-words').evaluate(el=>{for(const i of [2,8,6,3])el.children[i].click()});
  await q('.kw-audio[data-speech-word=down]').waitFor();
  assert.equal(await verdict(),'…');
  await q('.kw-groups button').last().click();await wait(0);
  await q('.kw-words button').last().click();
  await q('.kw-audio[data-speech-word="_unknown_"][data-speech-set=miss]').waitFor();
  assert.equal(await q('.kw-recording').textContent(),'bed');
  await finish();
  assert.equal(await verdict(),'up');
  await q('.speech-picker').selectOption('commands');
  await q('.sc-player[data-speech-word="_unknown_"][data-speech-set=miss]').waitFor();
  assert.equal(new URL(page.url()).hash,'#commands');
  await q('.speech-picker').selectOption('kws');
  await q('.kws .step:enabled').waitFor({timeout:30000});
  assert.equal(new URL(page.url()).hash,'#kws');
  assert.equal(await q('.kw-recording').textContent(),'bed');
  await finish();
  assert.equal(await verdict(),'up');
  await verification('Verification');
  // Generate WAVs from the same PCM bytes as native.py. No fixture URLs or
  // filenames are sent to Python. Long clip must select the interior window.
  const wav=await readFile(resolve(docs,'lab/commands/stop.wav'));
  const data=wav.subarray(wav.indexOf('data')+8);
  await local('long-sample.wav',Buffer.concat([Buffer.alloc(2*5073),data,Buffer.alloc(2*10913)]));
  await q('.kws-listen').click();
  await page.waitForFunction(()=>document.querySelector('.kw-audio audio').currentTime>0);
  await q('.kws-listen').click();
  await q('.kws-wave').press('ArrowRight');
  assert.ok(+(await q('.kws-wave').getAttribute('aria-valuenow'))>=5);
  await step(1);assert.match(await q('.kws .watch output').textContent(),/5073, 21073/);
  await finish();assert.equal(await verdict(),'stop');
  await local('short-sample.wav',data.subarray(2*1600,2*12601));
  await step(1);assert.match(await q('.kws .watch output').textContent(),/11001 .*4999/);
  await finish();assert.equal(await verdict(),'stop');
  await local('quiet.wav',Buffer.alloc(32000));
  await finish();assert.equal(await verdict(),'silence');
  await jump(26);assert.match(await q('.kws .watch output').textContent(),/true/);
  await step(27);assert.match(await q('.kws .watch output').textContent(),/\+0.3/);
  await local('wrong-rate.wav',Buffer.alloc(32000),8000);
  assert.equal(await q('.kw-recording').textContent(),'quiet.wav');
  await q('.kw-status button').click();
  await q('.kws .enlarge').click();await q('.bench.expanded').waitFor();
  await page.keyboard.press('Escape');
  await q('.bench:not(.expanded)').waitFor();
  for(const width of [320,375,412,824]){
    await page.setViewportSize({width,height:800});
    await version('guide');await fits(width);
    await version('raw');await q('.kw-files [data-file=model]').click();await fits(width);
    await version('trace');await fits(width);
    if(width===320){await shot('narrow');await verification('Verification')}
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:375,height:810});
  await page.goto(origin+'/?word=right&lang=zh#kws');
  await q('.kws .step:enabled').waitFor({timeout:30000});
  assert.equal(await q('.kws [data-version=guide]').textContent(),'讲解');
  await q('.kws .speed select').selectOption('2');
  await wait(28);
  assert.equal(await verdict(),'right');
  await shot('mobile');
  await verification('复现核对');
  for(const width of [320,375,412,768,824,932,1100]){
    await page.setViewportSize({width,height:840});
    await version('guide');await fits(width);
    await version('raw');await q('.kw-files [data-file=model]').click();await fits(width);
    if(width===375)await shot('mobile-weights');
    await version('trace');await fits(width);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS · 28 live stops, prior calls, raw source / NPZ, pause + finish, shared clips, local WAV, auto, EN + 中文, 8 widths');
}finally{await close()}
