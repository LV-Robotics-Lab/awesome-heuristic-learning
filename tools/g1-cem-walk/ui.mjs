import {local} from '../dyno/local.mjs';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2]||'audit');
mkdirSync(dir,{recursive:true});
const {page,close,origin,errors}=await local();
page.setDefaultTimeout(12000);
let fetches=0,corrupt=false;
for(const prefix of ['https://raw.githubusercontent.com/jliu44490-create/g1-heuristic-walk/','https://cdn.jsdelivr.net/gh/jliu44490-create/g1-heuristic-walk@']){
  await page.route(prefix+'**',route=>{
    fetches++;
    const name=route.request().url().split('g1_heuristic_walk/').at(-1);
    if(corrupt)return route.fulfill({body:'corrupt',headers:{'Access-Control-Allow-Origin':'*'}});
    if(!process.env.G1||process.env.LIVE)return route.continue();
    return route.fulfill({path:resolve(process.env.G1,name),headers:{'Access-Control-Allow-Origin':'*'}});
  });
}
const $=s=>page.locator(s),bench=$('.bench'),shot=async name=>{
  await page.waitForTimeout(175);await bench.screenshot({path:dir+'/'+name+'.png'});
};
const show=async()=>console.log('bench',(await bench.innerText()).slice(0,520));
const ready=async()=>{
  await page.waitForSelector('.bench[data-ready="true"],.cem-gate .cem-load:text("Retry"),.cem-gate .cem-load:text("重试")',{timeout:90000});
  if(await bench.getAttribute('data-ready')!=='true')throw Error(await $('.cem-gate output').innerText());
};
const done=()=>$('.bench[data-done="true"]').waitFor({timeout:100000});
const press=s=>$(s).click({timeout:6500});
const at=k=>$('.bench[data-cem-tick="'+k+'"]').waitFor({timeout:6500});
const crop=async(width,name)=>{
  await page.setViewportSize({width,height:1110});await shot(name);
  const overflow=await bench.evaluate(el=>['.stage-head','.cem-actions','.cem-codehead','.tools','.editor-head','.measure','.listing']
    .filter(key=>{const node=el.querySelector(key);return node&&node.scrollWidth>node.clientWidth+2}));
  console.log('width',width,overflow);
  assert.deepEqual(overflow,[]);
};
try{
  await page.goto(origin+'/#g1-cem-walk',{waitUntil:'domcontentloaded'});
  await $('.cem-load').waitFor();await show();await shot('intro');
  assert.equal(fetches,0);
  assert.equal(await $('.g1-skill').inputValue(),'20');
  await press('.cem-load');await ready();await page.waitForTimeout(440);await press('.toggle');
  await show();await shot('pause');
  await press('.cem-find');await $('.cem-pop').waitFor({timeout:65000});
  console.log('landing',await $('.cem-pop').innerText());await shot('landing');
  await press('.cem-pop button');
  await shot('foot');
  await press('.cem-calls');await shot('calls');
  await $('.listing button').filter({hasText:'Controller.control'}).first().click({timeout:5500});
  await shot('detail');await press('.rv-location');await shot('source');
  await $('.rv-raw select').selectOption('artifacts/selected.json');
  assert.match(await $('.rv-raw').innerText(),/contact_feedback/);
  await press('[data-version="guide"]');
  assert.match(await $('.rv-guide').innerText(),/29 joint/);
  await press('[data-version="trace"]');
  await press('.cem-tick');
  await $('.cem-view').selectOption('feet');await shot('feet');
  await $('.cem-view').selectOption('both');
  await press('.rv-end');await done();await show();await shot('end');
  assert.match(await $('.cem-dials').innerText(),/32 switches/);
  await press('.cem-score');await shot('score');
  await press('.cem-pop button');
  await press('.cem-lane[data-cem="0"]');
  assert.match(await $('.cem-lane-key').innerText(),/Baseline/);
  await crop(1024,'small');
  await crop(390,'mobile');
  await crop(320,'narrow');
  await page.setViewportSize({width:1430,height:920});
  await press('.reset');await ready();await at(0);
  await press('.cem-tick');await at(1);
  assert.equal(await $('.cem-clock').innerText(),'0.002 s');
  await press('.step');
  assert.equal(await $('.cem-clock').innerText(),'0.000 s');
  await press('.cem-tick');await at(1);
  assert.equal(await $('.cem-clock').innerText(),'0.002 s');
  await press('.check-toggle');assert.match(await $('#run-checks').innerText(),/1\.46/);
  await $('.g1-skill').selectOption('0');
  await page.waitForURL('**/#g1walk');
  await $('.g1-skill').selectOption('20');
  await $('.cem-load').waitFor();
  await page.setViewportSize({width:390,height:1160});
  await page.goto(origin+'/?lang=zh&cemSide=0&cemCase=2&cemAt=1620#g1-cem-walk',{waitUntil:'domcontentloaded'});
  await $('.cem-load').waitFor();await shot('zh-intro');
  await press('.cem-load');await ready();await at(1620);
  await crop(390,'zh');await press('.cem-info');await shot('zh-info');await press('.cem-pop button');
  await press('.cem-find');await $('.cem-pop').waitFor({timeout:17000});
  await shot('zh-contact');
  await press('.cem-pop button');
  await page.goto(origin+'/#g1-cem-walk',{waitUntil:'domcontentloaded'});
  corrupt=true;await press('.cem-load');
  await $('.cem-load:text("Retry")').waitFor({timeout:28000});
  await shot('bad-source');
  assert.equal(await bench.getAttribute('data-ready'),'false');
  assert.equal(await $('.cem-world canvas').count(),0);
  if(process.env.G1){
    const before = fetches;
    const paths=['baseline.py','model.py','simulation.py','controller.py','evaluate.py','train.py','artifacts/selected.json'];
    await $('.cem-files').setInputFiles(paths.map(n=>resolve(process.env.G1,n)));
    await ready();
    assert.equal(fetches,before);
    await press('.toggle');await shot('offline');
  }
  assert.deepEqual(errors,[]);
  console.log('Source checks, nested execution, paired starts, CLI paths, and responsive layouts passed.');
} catch(e){await show();await shot('error').catch(()=>{});throw e}
finally{await close()}
