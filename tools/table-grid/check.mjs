
// Exercise the mounted UI. Native predictions never enter the page.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {sha} from '../../docs/lab/table-grid/manifest.js';

const {chromium}=createRequire(import.meta.url)(process.env.PW||'playwright');
const root=process.env.SITE||'http://127.0.0.1:4306/';
const proc=spawnSync(process.env.PYTHON||'python3',[fileURLToPath(new URL('./native.py',import.meta.url))],{encoding:'utf8'});
assert.equal(proc.status,0,proc.stderr);
const ref=JSON.parse(proc.stdout);
assert.equal(ref.sha,sha);
assert.equal(ref.rows.length,20);
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-background-networking','--disable-sync','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1'
]});
try{
  const errors=[],cases=[];
  const p=await browser.newPage({reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  const q=selector=>p.locator(selector);
  const bench=q('.table-grid');
  const get=attr=>bench.getAttribute('data-'+attr);
  await p.goto(root+'#table-grid',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('.table-grid[data-ready=true], .table-grid .rv-wait small',{timeout:60000});
  assert.equal(await get('ready'),'true',await q('.rv-wait').textContent());
  const versions=JSON.parse(await get('versions'));
  assert.equal(await get('cursor'),'-1');
  assert.equal(await get('structure'),null);
  await q('.table-grid .step').click();
  await p.waitForSelector('.table-grid[data-cursor="0"]');
  assert.equal(await get('structure'),null);
  for(const {name,model,pixelSha256,geometry,...published} of ref.rows){
    for(const [css,key] of [['.tg-sample',name],['.tg-model',model]]){
      if(await q(css).inputValue()!==key)await q(css).selectOption(key);
    }
    if(await get('done')!=='true')await q('.table-grid .rv-end').click();
    await p.waitForSelector('.table-grid[data-done=true], .tg-message[title]:visible',{timeout:30000});
    assert.equal(await get('done'),'true',await q('.tg-message').getAttribute('title'));
    assert.equal(await get('input'),pixelSha256,name+' '+model+' decoded input');
    const actual=JSON.parse(await get('structure'));
    assert.deepEqual(actual,geometry,name+' '+model+' rotation, row and column edges, spans');
    const [turn,y,x,spans]=actual;
    const steps=1+Number(await get('cursor'));
    assert(steps>2);
    cases.push({name,model,pixelSha256,steps,turn,rows:y.length-1,columns:x.length-1,merges:spans.length,
      geometrySha256:createHash('sha256').update(JSON.stringify(actual)).digest('hex'),
      matchesNative:true,...published});
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({sha,native:ref.native,browser:{chrome:browser.version(),...versions},
    compared:cases.length,releaseCount:cases.filter(c=>c.matchesRelease).length,cases},null,2));
}finally{
  await browser.close();
}
