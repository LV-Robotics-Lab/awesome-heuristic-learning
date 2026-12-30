// Independent reference. Serve unmodified files from a checked-out release.
// Nothing below rewrites physics.js, simulation time or the worker's messages.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,base='http://127.0.0.1:4216/',select='flick 1630419923 1630420058 1630419917 1630420033']=process.argv.slice(2);
if(!root||new URL(base).hostname!=='127.0.0.1')throw Error('Provide release checkout and local preview');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined});
try{
  const page=await browser.newPage();
  const dir=base+'lab/dexcuber/reference/';
  await page.route(dir+'**',async route=>{
    const url=route.request().url();
    const name=url.slice(dir.length);
    if(!['physics.js','mujoco.js','mujoco.wasm','manifest.json','actions.bin.gz','fingers.bin.gz','policy.gz','hand.xml.gz'].includes(name))
      return route.abort();
    const mime=name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'text/javascript':'application/octet-stream';
    await route.fulfill({status:200,contentType:mime,body:await readFile(join(root,name))});
  });
  page.on('pageerror',err=>console.error(err.message));
  await page.goto(base+'lab/dexcuber/worker.txt');
  await page.evaluate(async()=>{
    const {setup,quarter}=await import('./input.js');
    const {makePlanner}=await import('./planner.mjs');
    const {read}=await import('./world.js');
    const {tables,homes}=await (await read('planner.bin')).json();
    const planner=makePlanner(tables);
    const worker=new Worker('./reference/physics.js',{type:'module'});
    const ask=(data,answer)=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Worker timed out')),180000);
      let turns=0;
      worker.onmessage=({data:d})=>{
        if(d.type==='plan')turns=d.turns.length;
        if(d.type==='error')reject(Error(d.message));
        if(d.type!==answer)return;
        clearTimeout(timer);
        resolve({turns,...d});
      };
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage(data);
    });
    const ready=await ask({type:'setup',tables,homes},'ready');
    if(ready.version!=='3.17.0')throw Error('Version');
    window.run=async value=>{
      const {word}=setup(value);
      const state=planner.apply(tables.solved,quarter(word));
      const {wall,...result}=await ask({type:'solve',state,mode:'human'},'done');
      return {value,...result};
    };
  });
  for(const value of select.split(' ')){
    const answer=await page.evaluate(v=>window.run(v),value);
    assert.equal(answer.type,'done');console.log(JSON.stringify(answer));
  }
}finally{await browser.close()}
