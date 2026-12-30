// Read the actual camera result after the 700 ms opening hold.
import {start,physics} from './chrome.mjs';
import {writeFileSync} from 'node:fs';
const [base='http://127.0.0.1:4216/',key='impact',path]=process.argv.slice(2);
const browser=await start();
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e));
  page.on('console',m=>console.log(m.text().slice(0,256)));
  await page.route('**/nero-check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(base+'nero-check.html');
  await page.exposeFunction('save',(name,data)=>{if(path)writeFileSync(path+'/'+name,Buffer.from(data,'base64'))});
  const out=await page.evaluate(async({loader,key})=>{
    const {world}=await import('./lab/nero/world.js');
    const mj=await (0,eval)('('+loader+')')();
    const sim=await world(mj,key,new AbortController().signal);
    sim.tick(null,700);
    const [a,p,r]=sim.sense();
    const counts={};
    for(const k of sim.eye.labels)counts[k]=(counts[k]||0)+1;
    await window.save(key+'.bin',new Uint8Array(a.buffer).toBase64());
    await window.save(key+'-labels.bin',sim.eye.labels.toBase64());
    const out={counts,p:Array.from(p),r:Array.from(r),ng:sim.model.ngeom};
    sim.destroy();
    return out;
  },{loader:physics.toString(),key});
  console.log(out);
}finally{await browser.close()}
