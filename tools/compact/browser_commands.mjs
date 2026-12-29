// Supply only PCM frames to classify(). The reference labels stay in Node.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {inputs} from '../../docs/lab/commands/inputs.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv.find(x=>x.startsWith('http'))||'http://127.0.0.1:4198/';
const folder=process.argv.find(x=>x.startsWith('--data='))?.slice(7);
const dig=b=>createHash('sha256').update(b).digest('hex');
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome'});
try{
  console.log(browser.version());
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('#commands',base).href,{waitUntil:'domcontentloaded'});
  const root=page.locator('.sc-player');
  await root.waitFor();
  if(folder){
    await page.evaluate(async()=>{
      const {classify}=await import('./lab/commands/model.js?v=list');
      window.inferBatch=encoded=>{
        const raw=Uint8Array.from(atob(encoded),v=>v.charCodeAt(0));
        const view=new DataView(raw.buffer),answers=[];
        for(let i=0;i<raw.length;){
          const n=view.getUint16(i,true);
          const pcm=new Int16Array(raw.buffer,i+2,n);
          const state={};
          for(const _ of classify(pcm,state)){}
          const core=state.scores?.slice(0,10);
          answers.push([state.result,core?core.indexOf(Math.max(...core)):null]);
          i+=2+2*n;
        }
        return answers;
      };
    });
    for(const [name,sha] of [
      ['manifest','e84ebfbc8d11fca963a3e10265860aee64208f06bad4608bb952cfe5373333c5'],
      ['.','ff5d20445476f932b5299cd1359ad9c90a62807a102a04ba4fe241b263da3b5a']
    ]){
      const data=readFileSync(join(folder,name,'pcm.bin'));
      const labels=readFileSync(join(folder,name,'labels.bin'));
      assert.equal(dig(labels),sha);
      const closed=name==='manifest'?readFileSync(join(folder,name,'core.bin')):null;
      if(closed)assert.equal(dig(closed),'f9a137fbb627f34d46b9bdd47bf73a25161385a34ee4f5ec7cc702409ebc2167');
      const found=[];
      for(let offset=0;offset<data.length;){
        const start=offset;
        for(let n=0;n<48&&offset<data.length;n++)offset+=2+2*data.readUInt16LE(offset);
        assert(offset<=data.length);
        found.push(...await page.evaluate(value=>window.inferBatch(value),data.subarray(start,offset).toString('base64')));
      }
      assert.equal(found.length,labels.length);
      for(const [i,[p,c]] of found.entries()){
        assert.equal(p,labels[i],'Prediction at row '+i);
        if(closed&&closed[i]!==255)assert.equal(c,closed[i],'Core word at row '+i);
      }
      console.log(name,found.length,'predictions',dig(Uint8Array.from(found,r=>r[0])));
    }
  }
  for(const lang of ['en','zh']){
    if(lang==='zh'){
      await page.setViewportSize({width:360,height:800});
      await page.goto(new URL('?lang=zh#commands',base).href,{waitUntil:'domcontentloaded'});
      await root.waitFor();
    }
    const labels=[...inputs.labels.slice(0,10),...(lang==='zh'?['静音','其他词']:['Silence','Other'])];
    for(const [slot,record] of inputs.examples.entries()){
      if(slot===12)await root.locator('.sc-sets button').nth(1).click();
      await root.locator('.sc-wordset button').nth(slot%12).click();
      await page.waitForFunction(file=>document.querySelector('.sc-player[aria-busy=false] .sc-deck strong')?.title===file,record.file);
      await root.locator('.sc-note button').click();
      const out=root.locator('.sc-deck strong').last();
      await page.waitForFunction(()=>document.querySelector('.sc-deck div:last-child strong')?.dataset.hit);
      assert.equal(await out.textContent(),labels[record.expected]);
      assert.equal(await out.getAttribute('data-hit'),String(slot<12));
    }
    console.log(lang,inputs.examples.length,'UI predictions matched');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
