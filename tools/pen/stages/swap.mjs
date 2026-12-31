// Supply one command tape at a time after the measured decision, before any physics.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const items=JSON.parse(readFileSync(0,'utf8'));
const base=process.argv[2],root=new URL('lab/',base).href;
async function run({root,items}){
  const [{load},{Runner}]=await Promise.all([import(root+'pen/stages/index.js'),import(root+'runner.js')]);
  const results=[];
  for(const mm of ['16','17.6']){
    const grip=mm==='16'?'catch995':'catch995-wide';
    const task=await load({zh:false,options:{grip}}),runner=new Runner(task);
    for(const rec of items.filter(r=>r.mm===mm)){
      runner.reset(rec.seed);
      while(!task.targets()&&!runner.done)runner.next();
      const v=task.targets();
      if(!v||task.result().step!==0||v.length!==96)throw Error('Expected 96 targets at release');
      const before=new Float64Array(v.flat());
      const digest=await crypto.subtle.digest('SHA-256',before);
      if(Array.from(new Uint8Array(digest),a=>a.toString(16).padStart(2,'0')).join('')!==rec.web)
        throw Error('Browser target mismatch');
      for(let i=0;i<96;i++)for(let j=0;j<22;j++)v[i][j]=rec.tape[i][j];
      const hash=await crypto.subtle.digest('SHA-256',new Float64Array(task.targets().flat()));
      if(Array.from(new Uint8Array(hash),a=>a.toString(16).padStart(2,'0')).join('')!==rec.native)
        throw Error('Replacement tape mismatch');
      while(!runner.done)runner.next();
      const r=task.result();
      if(r.score.warning)throw Error('Physics warning');
      results.push({mm,seed:rec.seed,passed:+r.score.passed,turns:r.turns,step:r.step});
    }
    task.destroy();
  }
  postMessage(results);
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.route('**/__swap__.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('__swap__.html',base).href);
  const script='('+run.toString()+')('+JSON.stringify({root,items})+').catch(e=>postMessage({error:String(e),stack:e.stack}))';
  const results=await page.evaluate(src=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const w=new Worker(url,{type:'module'});
    w.onmessage=({data})=>{
      w.terminate();URL.revokeObjectURL(url);
      if(data.error)reject(Error(data.error+' '+data.stack));else resolve(data);
    };
    w.onerror=e=>reject(Error(e.message));
  }),script);
  console.log(JSON.stringify(results));
}finally{await browser.close()}
