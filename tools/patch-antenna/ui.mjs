// Browser integration and trace regression checks. No external pages are opened.
import {local} from '../dyno/local.mjs';
import {resolve} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2]||'audit');
mkdirSync(dir,{recursive:true});
const {page,close,origin,errors}=await local();
page.setDefaultTimeout(11000);
const {ANT,LIVE,SWEEP}=process.env;
let fetches=0,corrupt=false;
for(const prefix of ['https://raw.githubusercontent.com/SheenaAsuka/heuristic-learning-poisson/',
                     'https://cdn.jsdelivr.net/gh/SheenaAsuka/heuristic-learning-poisson@']){
  await page.route(prefix+'**',route=>{
    fetches++;
    const headers={'Access-Control-Allow-Origin':'*'};
    if(corrupt)return route.fulfill({body:'invalid input',headers});
    if(!ANT||LIVE)return route.continue();
    const file=route.request().url().slice(prefix.length).split('/').slice(1).join('/');
    if(!/^(src|results)\/antenna\/(stage[12]\.py|stage1\.csv|testsets\.npz)$/.test(file))return route.abort();
    return route.fulfill({path:resolve(ANT,file),headers});
  });
}
const $=q=>page.locator(q),bench=$('.bench');
const shot=async key=>{
  await page.waitForTimeout(90);await bench.screenshot({path:resolve(dir,key+'.png')});
};
const ready=async()=>{
  await page.waitForSelector('.bench[data-ready="true"],.ant-gate .ant-load:enabled:text("Retry"),.ant-gate .ant-load:enabled:text("重试")',
                             {timeout:90000});
  if(await bench.getAttribute('data-ready')!=='true')throw Error(await $('.ant-gate output').innerText());
};
const done=()=>$('.bench[data-done="true"]').waitFor({timeout:45000});
const at=k=>$('.bench[data-patch-at="'+k+'"]').waitFor();
const state=k=>$('.bench[data-patch-tag="'+k+'"]').waitFor();
const press=q=>$(q).click({timeout:6500});
const model=v=>press('[data-ant-model="'+v+'"]');
const src=()=>$('.ant-src .on code').innerText();
async function stages(names){
  const expected=names.split(' ');
  const values=$('.ant-phase');
  assert.equal(await values.locator('option').count(),expected.length);
  let before=0;
  for(const [i,name] of expected.entries()){
    await values.selectOption({index:i});
    await state(name);
    const counter=Number(await bench.getAttribute('data-patch-at'));
    if(i)assert.ok(counter>before);
    before=counter;
    assert.equal(Number((await $('.ant-live span').first().innerText()).split(' / ')[0]),counter+1);
    if(name==='ref'||name==='power'){
      assert.equal(await $('.ant-mode').isVisible(),name==='ref');
      assert.equal(await peak(),'—');
    }
    if(['echo','inside','terms','load','links','rays','combine'].includes(name))await shot(name);
  }
}
const peak=()=>$('.ant-metrics div:first-child output').innerText();
const crop=async(width,key)=>{
  await page.setViewportSize({width,height:1120});await shot(key);
  const overflow=await bench.evaluate(el=>['.stage-head','.ant-stagebar','.ant-key','.ant-inspect','.ant-metrics',
    '.ant-live','.tools','.editor-head','.measure','.listing'].filter(key=>{
      const node=el.querySelector(key);return node&&node.scrollWidth>node.clientWidth+2
    }));
  console.log('width',width,overflow);
  assert.deepEqual(overflow,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
};
const goto=async q=>{
  await page.goto('about:blank');
  await page.goto(origin+'/'+q+'#patch-antenna',{waitUntil:'domcontentloaded'});
  await $('.ant-load').waitFor();
};
try{
  await goto('?patch=3');
  assert.equal(fetches,0);
  await shot('gate');
  const cases=$('.ant-options button');
  await cases.nth(2).click();
  assert.equal(await bench.getAttribute('data-patch'),'36');
  assert.match(await $('.ant-board').innerText(),/36/);
  await cases.nth(0).click();
  assert.equal(fetches,0);
  assert.equal(await bench.getAttribute('data-patch'),'3');
  await press('.check-toggle');
  assert.match(await $('#run-checks').innerText(),/128/);
  await press('.check-toggle');
  await press('.ant-all');
  await $('.ant-table button').first().waitFor();
  assert.equal(await $('.ant-table button').count(),128);
  await press('.ant-close');
  await press('.ant-load');await ready();
  await page.waitForSelector('.bench[data-patch-tag="fold"],.bench[data-patch-tag="inside"]');
  await press('.toggle');
  assert.equal(await peak(),'—');
  await shot('fold');
  await $('.ant-phase').selectOption({index:6});
  await state('voltage');await shot('voltage');
  assert.match(await src(),/solve\(A, b\)/);
  const pick=async(x,y)=>{
    const b=await $('.ant-world').boundingBox();
    await page.mouse.click(b.x+b.width*x,b.y+b.height*y);
  };
  await pick(.5,.5);
  assert.match(await $('.ant-samples').innerText(),/mask|∠/);
  await press('.ant-probe');
  for(const [u,v] of [[.53,.525],[.525,.47],[.445,.455],[.465,.345],[.54,.372],[.574,.36]]){
    await pick(u,v);
    if((await $('.ant-samples').innerText()).includes('|V|'))break;
  }
  assert.match(await $('.ant-samples').innerText(),/∠/);
  await shot('edge-reading');await press('.ant-probe');
  const before=await $('.ant-world').screenshot();
  const box=await $('.ant-world').boundingBox();
  await page.mouse.move(box.x+.52*box.width,box.y+.45*box.height);
  await page.mouse.down();
  await page.mouse.move(box.x+.74*box.width,box.y+.58*box.height,{steps:4});
  await page.mouse.up();
  assert.ok(!before.equals(await $('.ant-world').screenshot()));
  await shot('orbited');await press('.ant-home');
  await press('.ant-vars summary');
  assert.match(await $('.ant-vars pre').innerText(),/v =/);await shot('variables');
  await press('.ant-vars summary');
  await press('.ant-live button');await shot('tree');await press('.ant-stack div:nth-child(3) button:first-child');
  assert.match(await $('.ant-live code').innerText(),/assemble/);
  await press('.ant-live button');await press('.ant-live button');
  await stages('mask fold inside edges terms load voltage links radiate power ref diff rmse rel phase result');
  await done();await shot('end');
  const v10=await peak();
  const angle=await $('.ant-probe').innerText();
  await pick(.71,.43);
  assert.notEqual(angle,await $('.ant-probe').innerText());
  await press('.ant-probe');
  assert.match(await $('.ant-samples').innerText(),/Eθ/);
  await press('.ant-probe');
  assert.match(await $('.ant-samples').innerText(),/Eφ/);await shot('probe');
  await press('.ant-home');
  await $('.ant-mode').selectOption('ref');
  await $('.ant-mode').selectOption('pred');
  await $('.ant-mode').selectOption('both');
  assert.notEqual(v10,'—');
  await press('.ant-compare');await done();
  const v9=await peak();
  assert.notEqual(v9,v10);await shot('h9');
  await press('.ant-compare');await done();
  assert.equal(await peak(),v10);
  await $('.ant-mode').selectOption('error');await press('.ant-focus');
  await $('.ant-world').focus();await page.keyboard.press('ArrowUp');
  await shot('error-lobe');
  await press('.ant-home');
  await press('.ant-layers');await shot('layers');
  assert.equal(await $('.ant-layers').getAttribute('aria-pressed'),'true');
  await press('.ant-layers');
  await press('[data-version="guide"]');await shot('guide');
  await press('[data-version="raw"]');
  await $('.rv-raw select').selectOption('H9 · V');
  assert.equal((await $('.rv-raw pre').innerText()).split('\n').length,993);
  await $('.rv-raw select').selectOption('H10 · C, W');
  assert.equal((await $('.rv-raw pre').innerText()).split('\n').length,170);
  await press('[data-version="trace"]');
  await press('.reset');await at(0);
  await press('.step');await at(1);
  await press('.rv-prev');await at(0);
  await model(9);await press('.toggle');
  await $('.ant-phase').selectOption({index:5});
  await state('current');await shot('current');
  assert.match(await src(),/L\*=Q/);
  await stages('mask rays echo path modes current path modes current combine average correct power ref diff rmse rel phase result');
  await done();
  await $('.speed select').selectOption('4');await press('.toggle');await ready();await done();
  assert.equal(await peak(),v9);
  await crop(1024,'small');await crop(821,'tablet');
  await crop(390,'mobile');await crop(320,'narrow');
  await press('.ant-all');await $('.ant-sort').selectOption('1');
  await shot('table-320');
  assert.equal(await $('.ant-table button').first().getAttribute('data-board'),'20');
  if(SWEEP){
    await press('.ant-sweep');
    await page.waitForSelector('.ant-sweep:text("Show records")',{timeout:540000});
    await shot('sweep');console.log('Sweep',await $('.ant-report-note').innerText());
    assert.match(await $('.ant-report-note').innerText(),/128 \/ 128/);
    await press('.ant-sweep');
  }
  await press('.ant-table [data-board="20"]');await ready();await press('.rv-end');await done();
  await press('.ant-compare');await done();assert.ok(Number(await peak())>.1);
  await page.setViewportSize({width:390,height:1120});
  await goto('?lang=zh&patch=20&patchModel=9&patchAt=1');
  await shot('zh-intro');
  await press('.ant-load');await ready();await at(1);
  assert.equal(await bench.getAttribute('data-patch-model'),'9');
  assert.equal(await bench.getAttribute('data-patch'),'20');
  await press('.rv-end');await done();await shot('zh');
  await press('.ant-all');await shot('zh-table');await press('.ant-close');
  await press('.enlarge');await page.keyboard.press('Escape');
  await $('.lab-tabs a[href$="#tanks"]').click();
  await page.waitForFunction(()=>location.hash==='#tanks'&&!document.querySelector('.ant-model'));
  for(const key of ['patch','patchAt','patchModel'])assert.equal(new URL(page.url()).searchParams.has(key),false);
  await goto('');corrupt=true;
  await press('.ant-load');await $('.ant-load:text("Retry")').waitFor({timeout:25000});
  await shot('bad-source');
  assert.equal(await bench.getAttribute('data-ready'),'false');
  if(ANT){
    const before=fetches;
    const files=['src/antenna/stage1.py','src/antenna/stage2.py','results/antenna/stage1.csv','results/antenna/testsets.npz'];
    const altered=files.map(n=>({name:n.split('/').at(-1),mimeType:'application/octet-stream',
                                  buffer:readFileSync(resolve(ANT,n))}));
    // Same file size, different content. SHA-256 must reject this before loading Python.
    altered[2].buffer[altered[2].buffer.length-2]^=1;
    await $('.ant-files').setInputFiles(altered);
    await page.waitForFunction(()=>document.querySelector('.ant-gate output')?.textContent.includes('SHA')||
      document.querySelector('.ant-gate output')?.textContent.includes('hash')||
      document.querySelector('.ant-gate output')?.textContent.includes('mismatch')||
      document.querySelector('.ant-gate output')?.textContent.includes('integrity'));
    assert.equal(await bench.getAttribute('data-ready'),'false');
    await $('.ant-files').setInputFiles(files.map(n=>resolve(ANT,n)));
    await ready();
    assert.equal(fetches,before);await shot('local');
    await page.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...rest){
        return type==='webgl2'?null:get.call(this,type,...rest);
      };
    });
    await goto('?patch=36&patchAt=0');
    await $('.ant-files').setInputFiles(files.map(n=>resolve(ANT,n)));
    await ready();await press('.rv-end');await done();
    await $('.ant-graphics').waitFor();
    assert.match(await peak(),/0.05768/);
    await press('.ant-compare');await done();assert.match(await peak(),/0.05181/);
    await shot('no-webgl');
  }
  assert.deepEqual(errors,[]);
  console.log('Source gating, H9/H10, trace, aliases, reported failure, local fallback, and layouts passed.');
}catch(e){
  console.log((await bench.innerText().catch(()=>'' )).slice(0,560));
  await shot('error').catch(()=>{});throw e;
}finally{await close()}
