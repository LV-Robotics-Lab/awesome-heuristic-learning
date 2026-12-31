/** Test the integrated page in a new browser without access to existing profiles. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

const {chromium}=createRequire(import.meta.url)('playwright');
const args=process.argv.slice(2);
const flag=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
const base=new URL(flag('--url')||'http://127.0.0.1:4307/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
assert.ok(flag('--model'),'Choose --model PATH/mandarin.weights');
const model=readFileSync(flag('--model'));
assert.equal(createHash('sha256').update(model).digest('hex'),'f4b827df9771e8daea440415c61aa416f4fe629d8d7406b687724d4c6affbb17');
const folder=flag('--screenshots'),online=args.includes('--online');
const app=new URL('../../docs/lab/wake-score/',import.meta.url);
const wav=readFileSync(new URL('samples/marvin-02.wav',app));
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
    '--disable-component-update','--disable-gpu','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1360,height:975},reducedMotion:'reduce'});
  page.setDefaultTimeout(13000);
  let modelRequests=0,sends=0,failure=false;
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))sends++});
  await page.route(/^https:/,route=>{
    const r=route.request();
    if(r.url()==='https://raw.githubusercontent.com/cailurus/ai-passport-xiaozhi-wake/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/nihaoxiaozhi/mandarin.weights'){
      modelRequests++;
      assert.equal(r.method(),'GET');assert.ok(!r.headers().referer&&!r.headers().cookie);
      if(failure)return route.fulfill({status:503,body:'Test of file fallback'});
      return online?route.continue():route.fulfill({body:model});
    }
    return route.abort();
  });
  const b=page.locator('.wake-score'),s=x=>b.locator(x),txt=x=>s(x).textContent();
  const attr=k=>b.getAttribute('data-'+k);
  async function snap(key){
    if(folder)await b.screenshot({path:folder+'/'+key+'.png',animations:'disabled'});
  }
  const step=async(line,frame)=>{
    await s('.step').click();await at(line,frame);
  };
  async function at(line,frame){
    await page.waitForSelector('.wake-score[data-wake-line="'+line+'"]'+(frame==null?'':'[data-wake-frame="'+frame+'"]'));
    assert.equal(await s('.rv-row.on').getAttribute('data-pos'),String(line));
    assert.equal(await txt('.rv-location'),'L'+line);
    assert.match(await txt('.wk-current'),new RegExp('L'+line+' · '));
  }
  async function finish(){
    await s('.rv-end').click();
    await page.waitForSelector('.wake-score[data-done="true"]');
  }
  async function load(query=''){
    const target=new URL(query+'#wake-score',base);
    await page.goto(target.href,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.wake-score[data-ready="true"]');
  }
  async function fit(){
    const bad=await b.evaluate(el=>[...el.querySelectorAll('.stage,.wk-stage,.wk-tabs,.wk-input,.wk-signal,.wk-reference,.wk-params,.wk-metrics,.wk-line,.wk-readout,.wk-gate,.wk-params table,.wk-roc')].
      filter(n=>n.clientWidth>0&&(n.scrollWidth>n.clientWidth+2||
        (n.classList.contains('wk-signal')&&n.scrollHeight>n.clientHeight+2))).
      map(n=>[n.className,n.clientWidth,n.scrollWidth,n.clientHeight,n.scrollHeight]));
    if(bad.length)await snap("overflow");assert.deepEqual(bad,[]);
  }
  const pane=i=>s('[data-pane="'+i+'"]').click();
  const pick=value=>s('.wk-clip').selectOption(value);
  const seek=async i=>s('.rv-seek').evaluate((el,k)=>{
    el.value=k;el.dispatchEvent(new Event('input',{bubbles:true}));
  },i);
  const stable=async()=>{
    await page.waitForTimeout(120);const pos=await attr('cursor');
    await page.waitForTimeout(300);assert.equal(await attr('cursor'),pos);
  };
  await load();await fit();
  assert.equal(await s('.wk-clip').inputValue(),'marvin-01');
  assert.equal(await s('.speech-picker').inputValue(),'wake-score');
  assert.equal(await txt('.wk-m2'),'—');
  await s('.wk-listen').click();await page.waitForTimeout(100);assert.match(await txt('.wk-listen'),/Stop/);
  await s('.wk-listen').click();
  await step(6);await step(7);
  assert.match(await txt('.wk-m1'),/32 × 251/);
  await s('.wk-canvas canvas').focus();
  const first=await txt('.wk-cell');await page.keyboard.press('End');assert.notEqual(await txt('.wk-cell'),first);
  await s('.speed select').selectOption('2');
  await s('.toggle').click();await page.waitForSelector('.wake-score[data-wake-line="9"]');await s('.toggle').click();await stable();
  await finish();await at(22);assert.equal(await txt('.wk-m2'),'263.1397');
  await snap('marvin');
  await s('.rv-prev').click();await at(21);assert.equal(await txt('.wk-m2'),'—');
  await s('.exec-button').click();const history=s('.exec-list li');
  assert.equal(await history.count(),16);
  const names=await history.allTextContents();
  assert.ok(names[1].includes('f › rfft')&&names[1].includes('f › absolute'));
  assert.ok(names[10].includes('f › exp'));
  await history.nth(8).locator('button').click();await at(14);
  await s('[data-version="guide"]').click();
  assert.match(await txt('.rv-guide .rv-hot h4'),/L14/);
  await s('.wk-original').click();
  assert.equal(await s('.rv-raw select').inputValue(),'f.py.txt');
  assert.equal(await txt('.rv-srcrow.rv-hot i'),'4');
  assert.equal(await s('.rv-srcrow code').evaluateAll(nodes=>nodes.map(n=>n.textContent).join('\n')),readFileSync(new URL('f.py.txt',app),'utf8'));
  await s('[data-version="trace"]').click();await finish();
  await pane(1);await fit();
  assert.equal(await txt('.wk-params tbody tr:first-child td:nth-child(3)'),'101');
  await s('.wk-index').fill('159');await s('.wk-index').press('Enter');
  assert.equal(await txt('.wk-point td:first-child'),'159');
  await seek(17-5);assert.equal(await txt('.wk-params tbody tr:first-child td:nth-child(3)'),'—');
  await pane(0);await at(18);
  await finish();
  await s('.wk-amp').selectOption('unit');await finish();
  assert.equal(await txt('.wk-m2'),'318.5099');
  await pane(2);await fit();
  assert.match(await txt('.wk-pcm-auc'),/96.71/);assert.match(await txt('.wk-unit-auc'),/98.09/);
  await snap('ranking');
  await pane(0);
  await s('.wk-file').setInputFiles({name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
  await s('.wk-warning').waitFor();assert.equal(await txt('.wk-m2'),'318.5099');
  await s('.wk-file').setInputFiles({name:'local.wav',mimeType:'audio/wav',buffer:wav});
  await page.waitForFunction(()=>document.querySelector('.wk-clip').value==='file');await finish();
  assert.equal(await txt('.wk-m2'),'772.2699');assert.ok(!page.url().includes('local.wav'));
  await pick('marvin-03');await s('.step').waitFor({state:'visible'});
  await page.waitForFunction(()=>location.search.includes('wakeClip=marvin-03'));
  await s('.wk-mode').selectOption('cn');await s('.wk-fetch').waitFor();
  assert.equal(modelRequests,0);assert.ok(await s('.step').isDisabled());assert.equal(await attr('wake-mode'),'pending');
  await s('.wk-fetch').click();await s('.wk-gate').waitFor({state:'hidden',timeout:16000});
  assert.equal(modelRequests,1);assert.equal(await s('.wk-clip').inputValue(),'xz-0');
  await step(503,0);await step(577,1);await stable();
  await finish();await at(577,151);assert.equal(await attr('wake-hits'),'110');
  assert.equal(await attr('cursor'),'385');await fit();
  await s('.rv-row[data-pos="601"] button').click();
  await at(601,110);assert.equal(await txt('.wk-m2'),'23828');
  const hit=Number(await attr('cursor'));await snap('trigger');
  await seek(hit-1);await at(592,110);assert.equal(await attr('wake-hits'),'');
  await step(601,110);assert.equal(await attr('wake-hits'),'110');
  await seek(65);await at(579,65);await step(569,65);await pane(1);assert.equal(await txt(".wk-params tbody tr:first-child td:last-child"),"—");await pane(0);await step(545,65);await step(562,65);
  await pane(1);await fit();assert.equal(await s('.wk-index').inputValue(),'1024');
  await s('.wk-index').fill('9215');await s('.wk-index').press('Enter');
  assert.equal(await txt('.wk-point td:first-child'),'9215');
  assert.equal(await txt('.wk-point td:nth-child(4)'),'—');
  await seek(75);assert.notEqual(await txt('.wk-point td:nth-child(4)'),'—');
  await pane(0);await s('.exec-button').click();
  const calls=await history.allTextContents();
  assert.ok(calls[66].includes('ww_xiaozhi_score_window › wwx_extract_wrap › wwx_extract_rich1024_v2'));
  assert.ok(calls[68].includes('wwx_fmix32 ×2048')&&calls[68].includes('wwx_fwht1024_i16_scaled ×2'));
  await history.nth(68).locator('button').click();await at(562,65);
  await s('[data-version="raw"]').click();assert.equal(await txt('.rv-srcrow.rv-hot i'),'562');
  await s('[data-version="trace"]').click();await s('.reset').click();
  assert.equal(await attr('cursor'),'-1');assert.equal(await attr('wake-hits'),'');
  await s('.speed select').selectOption('4');await s('.toggle').click();
  await page.waitForFunction(()=>Number(document.querySelector('.wake-score').dataset.wakeFrame)>=8);
  await s('.toggle').click();await stable();
  assert.ok(Number(await attr('wake-frame'))<65);await finish();assert.equal(await attr('wake-hits'),'110');
  await pick('xm-0');await page.waitForFunction(()=>location.search.includes('wakeClip=xm-0'));await finish();
  assert.equal(await attr('wake-hits'),'');assert.equal(await txt('.wk-cool'),'No trigger');
  await page.setViewportSize({width:390,height:850});
  await pane(2);await fit();await snap('cn-compare');
  await pane(1);await fit();await pane(0);await fit();
  failure=true;
  await load('?lang=zh&wake=cn&wakeClip=xz-1');await s('.wk-fetch').waitFor();
  assert.equal(modelRequests,1);await fit();
  await s('.wk-fetch').click();await page.waitForFunction(()=>document.querySelector('.wk-message').textContent.includes('文件'));
  assert.equal(modelRequests,2);
  const local=data=>s('.wk-model-file').setInputFiles({name:'mandarin.weights',mimeType:'application/octet-stream',buffer:data});
  await local(Buffer.alloc(4680));await page.waitForFunction(()=>document.querySelector('.wk-message').textContent.includes('不符'));
  await local(model);await s('.wk-gate').waitFor({state:'hidden'});await finish();
  await fit();assert.equal(await attr('wake-hits'),'95');await snap('cn-mobile');
  for(const width of [390,320,826]){
    await page.setViewportSize({width,height:855});
    for(const i of [1,2,0]){await pane(i);await fit()}
  }
  await s('.wk-mode').selectOption('en');await page.waitForSelector('.wake-score[data-wake-mode="en"]');
  await finish();await page.setViewportSize({width:375,height:850});
  assert.match(await txt('.wk-hint'),/阈值/);
  assert.equal(modelRequests,2);
  for(const i of [1,2,0]){await pane(i);await fit()}
  await snap('marvin-mobile');
  await pick('no');await page.waitForFunction(()=>location.search.includes('wakeClip=no'));
  await s('.speech-picker').selectOption('commands');await page.waitForSelector('.sc-player');
  assert.equal(new URL(page.url()).searchParams.get('word'),'no');
  assert.ok(!page.url().includes('wakeClip'));
  await page.locator('.speech-picker').selectOption('wake-score');await page.waitForSelector('.wake-score[data-ready="true"]');
  assert.equal(await s('.wk-clip').inputValue(),'no');
  assert.equal(sends,0);assert.deepEqual(errors,[]);
  console.log('Passed · Chrome '+browser.version()+' · two languages · 320–1360 px · both programs · '+(online?'live model GET':'local route fixture')+' and local file fallback');
}finally{await browser.close()}
