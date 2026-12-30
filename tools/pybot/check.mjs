// Use Playwright to run the shipped worker. No reference answers go to the bot.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('lab/pybot/',process.argv[2]||'http://127.0.0.1:4198/');
const expected=JSON.parse(await readFile(new URL('native.json',import.meta.url),'utf8'));
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
let turns=0,compared=0,totalLines=0;
const external=[],requests=[];
try{
  const page=await browser.newPage();
  page.on('request',r=>{
    if(r.url().startsWith('http')&&!r.url().startsWith(base.href))external.push(r.url());
    requests.push(r.url());
  });
  await page.goto(new URL('runtime.txt',base).href);
  await page.evaluate(()=>{
    const worker=window.bot=new Worker('./worker.js',{type:'module'});
    window.events=[];
    worker.onmessage=({data})=>window.events.push(data);
    worker.onerror=ev=>window.events.push({type:'error',message:ev.message});
  });
  let requestCount=0;
  for(const session of expected.sessions){
    await page.evaluate(()=>window.bot.postMessage({type:'reset'}));
    for(const row of session){
      await page.evaluate(text=>{
        window.events=[];
        window.bot.postMessage({type:'ask',text});
      },row.text);
      await page.waitForFunction(()=>window.events.some(e=>e.type==='error'||e.type==='answer'),null,{timeout:100000});
      const {ready,markers,payload}=await page.evaluate(()=>({
        ready:window.events.find(e=>e.type==='ready')?.counts,
        markers:window.events.filter(e=>e.type==='proposal').map(e=>e.value),
        payload:window.events.at(-1)
      }));
      if(payload.type==='error')throw Error(payload.message);
      if(!turns){assert.deepEqual(ready,expected.modules);requestCount=requests.length}
      const {history,result}=payload;
      const seq=history.map(r=>r[0]);
      const proposals=result.candidates.map(x=>[x.module,x.priority,x.reply]);
      assert.deepEqual(markers,result.candidates,row.text);
      assert.deepEqual({text:row.text,module:result.module,reply:digest(result.reply),
        candidates:proposals.map(o=>o[0]),proposals:digest(proposals),lineEvents:seq.length,trace:digest(seq)},row);
      assert.equal(requests.length,requestCount,'Network request after initialization');
      compared+=proposals.length;totalLines+=seq.length;
      console.log(++turns,result.module,proposals.length,seq.length);
    }
  }
  assert.deepEqual(external,[]);
  console.log('Matched',expected.sessions.length,'conversations,',turns,'turns,',compared,'candidates,',totalLines,'line events');
}finally{
  await browser.close();
}
