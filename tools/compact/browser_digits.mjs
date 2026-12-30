// Drive the live demo, then run its exact inference module on all test images.
// Neither labels nor reference predictions are passed to infer().
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv.find(x=>x.startsWith('http'))||'http://127.0.0.1:4198/';
const data=process.argv.find(x=>x.startsWith('--data='))?.slice(7);
assert(data,'Supply --data=PATH with the official test set and interpreter results');
const digest=b=>createHash('sha256').update(b).digest('hex');
function unpack(file,sha,offset){
  const bytes=readFileSync(join(data,file));
  assert.equal(digest(bytes),sha);
  return gunzipSync(bytes).subarray(offset);
}
const X=unpack('t10k-images-idx3-ubyte.gz','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6',16);
const labels=unpack('t10k-labels-idx1-ubyte.gz','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6',8);
assert.equal(X.length,784*10000);assert.equal(labels.length,10000);
const sizes=[154,147,130,128,96,78,79,80,85,86];
const refs=sizes.map(n=>readFileSync(join(data,(n>130?'numpy':'jelly')+'-'+n+'.bin')));
for(const ref of refs)assert.equal(ref.length,10000);
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome'});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('#mnist',base).href,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.hp-digit .d-model button');
  const buttons=page.locator('.hp-digit .d-model button');
  assert.equal(await buttons.count(),sizes.length);
  for(const [j,size] of sizes.entries()){
    await buttons.nth(j).click();
    assert.equal(await buttons.nth(j).getAttribute('aria-pressed'),'true');
    await page.waitForFunction(n=>document.querySelector('#lab .elapsed')?.textContent.includes(n+' B'),size);
  }
  const meta=await page.evaluate(async()=>{
    const {revision,parsePrograms,infer,linesFor}=await import('./lab/mnist/engine.js?v=readout');
    const {referenceFile}=await import('./lab/reference.js');
    const result=await referenceFile('https://raw.githubusercontent.com/'+revision,{credentials:'omit'});
    if(!result.ok)throw Error('Source unavailable');
    const {binaryPrograms,readBinary,layout}=await import('./lab/mnist/binary.js');
    const programs=await parsePrograms(await result.text());
    programs.push(...await Promise.all(binaryPrograms.map(spec=>readBinary(spec,new AbortController().signal))));
    const order=programs.map(p=>linesFor(p).flatMap((_,i)=>p.size<=86&&i===1?Array(layout(p.size).rounds).fill(i):[i]));
    window.batch=encoded=>{
      const pixels=Uint8Array.from(atob(encoded),v=>v.charCodeAt(0));
      const outputs=programs.map(()=>[]);
      for(let i=0;i<pixels.length;i+=784){
        const input=pixels.subarray(i,i+784);
        programs.forEach((p,j)=>{
          const state={};
          let line=0;
          for(const event of infer(state,p,input)){
            if(event.line!==order[j][line++])throw Error('Trace order');
          }
          if(line!==order[j].length||!(state.prediction>=0&&state.prediction<10))throw Error('Incomplete digit');
          outputs[j].push(state.prediction);
        });
      }
      return outputs;
    };
    return {revision,extra:programs.filter(p=>p.size<=86).map(p=>p.source),sizes:programs.map(p=>p.size)};
  });
  assert.deepEqual(meta.sizes,sizes);
  const predictions=sizes.map(()=>[]);
  for(let i=0;i<10000;i+=200){
    const encoded=X.subarray(784*i,784*(i+200)).toString('base64');
    const batch=await page.evaluate(x=>window.batch(x),encoded);
    batch.forEach((values,j)=>predictions[j].push(...values));
  }
  const records=predictions.map((v,j)=>{
    assert.equal(v.length,10000);
    let correct=0;
    v.forEach((digit,i)=>{
      assert.equal(digit,refs[j][i],'Program '+sizes[j]+', test index '+i);
      if(digit===labels[i])correct++;
    });
    return {bytes:sizes[j],matched:v.length,correct,sha256:digest(Buffer.from(v))};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(records.map(x=>x.correct),[9511,9526,9666,9666,9513,9508,9522,9526,9570,9494]);
  const disagreement=Array.from(labels,(truth,i)=>predictions.some(v=>v[i]!==predictions[0][i]));
  const different=disagreement.filter(Boolean).length;
  const allWrong=Array.from(labels,(truth,i)=>predictions.every(v=>v[i]!==truth)).filter(Boolean).length;
  assert.deepEqual([different,allWrong],[1317,52]);
  const report={browser:browser.version(),source:meta.revision,extra:meta.extra,records,different,allWrong};
  if(process.argv.includes('--viewer')){
    await page.locator('.d-full').click();
    await page.locator('.d-count b').waitFor({timeout:90000});
    const input=page.locator('.d-number');
    for(const [i,record] of records.entries()){
      await buttons.nth(i).click();
      assert.equal(await page.locator('.d-count b').textContent(),(record.correct/100).toFixed(2)+'%');
      await page.locator('.d-miss').click();
      const n=Number(await input.inputValue());
      assert.notEqual(labels[n],refs[i][n]);
    }
    await page.locator('.d-split').click();
    assert(disagreement[Number(await input.inputValue())]);
    for(const n of [115,290,2118,245,9999,0]){
      await input.fill(String(n));await input.press('Enter');
      await page.waitForFunction(i=>Number(new URL(location).searchParams.get('sample'))===i,n);
      assert.deepEqual((await page.locator('.d-result').allTextContents()).map(Number),refs.map(v=>v[n]));
    }
    await page.locator('.d-full').click();
    assert.equal(await page.locator('.d-strip [aria-pressed]').count(),15);
    assert.deepEqual(errors,[]);
  }
  const url=new URL('./digits.json',import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
  else{
    const {browser:testedWith,...expected}=JSON.parse(readFileSync(url));
    assert.deepEqual({source:meta.revision,extra:meta.extra,records,different,allWrong},expected);
  }
  console.log(report);
}finally{await browser.close()}
