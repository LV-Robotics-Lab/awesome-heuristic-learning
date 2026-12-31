// Export actual targets before contact. This test never reads a published score.
import {createRequire} from 'node:module';
import {appendFileSync,writeFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [base,out,sample='Infinity']=process.argv.slice(2);
if(!out)throw Error('Supply a preview URL and a scratch .gz file');
const root=new URL('lab/',base).href;

async function collect({root,sample}){
  const [{load},{plan,batches,readings}]=await Promise.all([
    import(root+'pen/stages/index.js'),import(root+'pen/stages/options.js')]);
  // A single physical start gives identical input at both diameters.
  const configs=['catch995','catch995-spread','catch995-base','catch995-spread-base',
    'catch995-wide-thick','settle','settle-skip',...Object.keys(readings)];
  const enc=new TextEncoder();
  async function flush(group){
    const bytes=new Blob(group).stream().pipeThrough(new CompressionStream('gzip'));
    const compressed=await new Response(bytes).arrayBuffer();
    postMessage({compressed},[compressed]);
  }
  for(const grip of configs){
    const cfg=plan(grip),task=await load({zh:false,options:{grip}});
    for(const batch of cfg.ranges){
      const [first,count]=batches[batch];
      let chunk=[];
      const n=Math.min(count,Number(sample));
      for(let j=0;j<n;j++){
        const seed=first+j;
        task.reset(seed);
        const it=task.tick();
        let ready=false;
        for(const event of it)if(event.line===task.guide.indices.reply){ready=true;break}
        if(!ready)throw Error('Python did not return two sequences');
        const {intro,loop,tick,bucket,weak,step}=task.result();
        if(step!==0)throw Error('Measurement taken after contact simulation started');
        const data=task.targets();
        if(data.length!==intro+loop)throw Error('Unexpected decision size');
        const header=[batch,grip,seed,intro,loop,tick,bucket,Number(weak??-1)].join(',');
        chunk.push(enc.encode(header+'\n'),new Float64Array(data.flat()));
        if(j%32===31||j===n-1){await flush(chunk);chunk=[]}
      }
      postMessage({note:[batch,grip,n]});
    }
    task.destroy();
  }
  postMessage({done:true});
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.route('**/__decisions__.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('__decisions__.html',base).href);
  writeFileSync(out,'',{flag:'wx'});
  await page.exposeFunction('writeBatch',b64=>appendFileSync(out,Buffer.from(b64,'base64')));
  await page.exposeFunction('progress',a=>console.log(...a));
  const code='('+collect.toString()+')('+JSON.stringify({root,sample})+').catch(e=>postMessage({error:String(e)+e.stack}))';
  await page.evaluate(src=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const w=new Worker(url,{type:'module'});
    let queue=Promise.resolve();
    w.onmessage=({data})=>{
      if(data.error)reject(Error(data.error));
      else if(data.done){URL.revokeObjectURL(url);w.terminate();queue.then(resolve,reject)}
      else if(data.note)queue=queue.then(()=>window.progress(data.note));
      else queue=queue.then(()=>{
        const u=new Uint8Array(data.compressed);
        let s='';
        for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));
        return window.writeBatch(btoa(s));
      });
    };
    w.onerror=e=>reject(Error(e.message));
  }),code);
}finally{await browser.close()}
