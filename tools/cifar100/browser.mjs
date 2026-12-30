// Check in a real browser. Intercept requests for input files locally.
// Reference predictions never enter the page.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {catalog as c} from '../../docs/lab/cifar100/catalog.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [repo,dir,base='http://127.0.0.1:4198/']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const [file,path,hash] of [
    ['test',resolve(dir,'test.bin'),c.test],
    ['module',resolve(repo,'cifar100/no-imports/wasm/test.wasm'),c.wasm]
  ]){
    const body=readFileSync(path);
    assert.equal(createHash('sha256').update(body).digest('hex'),hash);
    await page.route(new URL('local-'+file,base).href,r=>r.fulfill({body,contentType:'application/octet-stream'}));
  }
  // The live gallery runs only the 72.07% rules model. Exercise the old
  // interface in this isolated test page without exposing a public route.
  await page.route('**/lab/cifar100/book/index.js*',route=>route.fulfill({
    contentType:'text/javascript',body:"export {load} from '../index.js';"
  }));
  await page.route('**/lab/cifar100/book/style.css*',route=>route.fulfill({
    contentType:'text/css',body:"@import url('../style.css');"
  }));
  await page.goto(base+'?model=prefix1704&rule=53#cifar100',{waitUntil:'domcontentloaded'});
  await page.locator('.cf-end').waitFor();
  assert.equal(await page.locator('.cf-model option').count(),Object.keys(c.models).length);
  await page.locator('.cf-end').click();
  await page.locator('.cf-inspect').click();
  assert.match(await page.locator('.cf-bytes code').textContent(),/^\[988,1007\)/);
  await page.locator('.cf-close').click();
  await page.locator('.cf-thumbs div button').nth(11).click();
  for(const [model,answer] of [['columns256','crocodile'],['pairs256','skunk'],['columns1024','crocodile'],['pairs1024','skunk']]){
    await page.locator('.cf-model').selectOption(model);
    await page.locator('.cf-end').click();
    assert.equal(await page.locator('.cf-row span').first().textContent(),answer);
  }
  await page.locator('.cf-inspect').click();
  assert.equal(await page.locator('.cf-class select').inputValue(),'75');
  assert.match(await page.locator('.cf-bytes code').textContent(),/^\[64184,64185\) be · bit 3 · 10111/);
  assert.match(await page.locator('.cf-ids').textContent(),/855 − \(-2\) = 857$/);
  await page.locator('.cf-class select').selectOption('99');
  assert.match(await page.locator('.cf-bytes code').textContent(),/^\[64199,64200\)/);
  const rows=await page.evaluate(async()=>{
    const {catalog:c}=await import('./lab/cifar100/catalog.js?v=texture');
    const {unpack,predict,wasm}=await import('./lab/cifar100/rules.js?v=texture');
    const bytes=async x=>new Uint8Array(await (await fetch(x)).arrayBuffer());
    const {encoder,texture,classify}=await import('./lab/cifar100/texture.js?v=texture');
    const code=await bytes('./lab/cifar100/texture.wasm?v=texture');
    const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
    if(await sha(code)!==c.encoder)throw Error('Unexpected encoder');
    const machine=await encoder(code);
    const test=await bytes('./local-test'),module=await bytes('./local-module');
    const input=new Uint8Array(await new Response((await fetch('./lab/cifar100/inputs.bin?v=texture'))
      .body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if(await sha(input)!==c.digest)throw Error('Unexpected inputs');
    const out={};
    for(const [key,m] of Object.entries(c.models)){
      const model=(m.texture?texture:unpack)(key,input.subarray(m.offset,m.offset+m.size));
      const run=key==='wasm42'?await wasm(module,model.weights):null;
      const predictions=new Uint8Array(10000);
      let correct=0;
      for(let i=0;i<10000;i++){
        const rgb=test.subarray(i*3074+2,(i+1)*3074);
        predictions[i]=m.texture?classify(machine,model,rgb):predict(model,rgb);
        if(run&&run(rgb).best!==predictions[i])throw Error('Wasm disagreement at '+i);
        if(predictions[i]===test[i*3074+1])correct++;
      }
      out[key]=[correct,await sha(predictions)];
    }
    return out;
  });
  assert.deepEqual(errors,[]);
  console.log('Chromium',browser.version());
  for(const [key,m] of Object.entries(c.models)){
    assert.deepEqual(rows[key],[m.correct,m.prediction]);
    console.log(key,...rows[key]);
  }
}finally{await browser.close()}
