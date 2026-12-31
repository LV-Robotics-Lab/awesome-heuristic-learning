// Run in a fresh Chrome profile on a loopback copy of docs/. No user pictures.
import {launch,site} from './context.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]),portable=process.argv.includes('--await');
const mirror=process.env.OCR_FIXTURES;
const name=portable?'await':'frames';
fs.mkdirSync(dir,{recursive:true});
const {browser,ctx,page,errors}=await launch();
const outbound=[];
let disconnected=false;
try{
  // Serve a blank harness under the same origin as the gallery.
  await ctx.route('**/__ocr_test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>OCR test</title>'}));
  await page.goto(new URL('__ocr_test',site).href);
  if(mirror)await ctx.route(/^https:\/\/(raw\.githubusercontent\.com|huggingface\.co)\/.*/,r=>{
    const file=decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1));
    const folder=r.request().url().includes('/examples/')?'space':'upstream';
    return r.fulfill({path:path.join(mirror,folder,file),headers:{'Access-Control-Allow-Origin':'*'}});
  });
  ctx.on('request',r=>{if(disconnected)outbound.push(r.url())});
  await page.evaluate(async portable=>{
    const {prepare}=await import('/lab/ocr/prepare.js');
    window.log=[];
    window.load=await prepare(new AbortController().signal,()=>{},m=>{
      if(m.type==='worker-start')return;
      window.log.push(m);
    },portable);
  },portable);
  await page.waitForFunction(()=>log.length);
  const head=await page.evaluate(()=>log[0]);
  assert.equal(head.type,'ready',JSON.stringify(head));
  assert.equal(head.info.mode,name);
  assert.equal(head.info.samples.length,6,'All five optional Space examples are needed for the full test.');
  await ctx.setOffline(true);
  disconnected=true;
  const tests=[
    ['page','cn','demo.png'],['page','auto','demo.png'],['detect','cn','demo.png'],['page','en','demo.png'],
    ['page','en','page2.png'],['page','cn','page3.png'],
    ['line','en','crop1.png'],['line','cn','crop2.png'],['line','en','crop3.png'],
    ['page','auto','page2.png'],['page','auto','page3.png'],['line','auto','crop2.png'],
    ['line','fr','école'],['line','de','Büro'],['line','es','AÑO'],['line','ru','КНИГА'],
    ['line','vi','CẢM'],['line','it','CITTÀ'],['line','pt','AÇÃO'],
    ['page','en','Quiet Room'],['page','cn','印刷文字'],['line','en','Room 407'],
    ['page','cn',' '],['detect','en',' ']
  ];
  const report={browser:browser.version(),source:mirror?'checked local fixtures':'upstream over HTTPS',info:head.info,cases:[]};
  for(let i=0;i<tests.length;i++){
    const id=i+1,[mode,language,src]=tests[i],sample=src.endsWith('.png')?src:null;
    const record={id,mode,language,sample,generated:sample?null:src};
    if(!sample){
      const b64=await page.evaluate(src=>{
        const c=document.createElement('canvas');c.width=402;c.height=94;
        const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
        g.fillStyle='black';g.font='44px Arial, sans-serif';g.fillText(src,24,64);
        return c.toDataURL('image/png').split(',')[1];
      },src);
      const png=Buffer.from(b64,'base64');
      const file=path.join(dir,id+'.png');
      if(fs.existsSync(file))assert.deepEqual(fs.readFileSync(file),png);
      else fs.writeFileSync(file,png);
      await page.evaluate(b=>{window.photo=Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer},b64);
    }
    await page.evaluate(t=>{
      window.log=[];
      window.load.port.postMessage({...t,type:'run',buffer:t.sample?null:window.photo});
    },{id,mode,language,sample});
    await page.waitForFunction(()=>log.length);
    const first=await page.evaluate(()=>log[0].rows?.[0]?.tag||log[0].reason);
    assert.equal(first,'input','Unexpected initial event in '+id+' · '+first);
    await page.evaluate(id=>window.load.port.postMessage({type:'finish',id}),id);
    await page.waitForFunction(()=>['done','invalid'].includes(log.at(-1)?.type));
    const result=await page.evaluate(async()=>{
      const events=log.flatMap(x=>x.rows||[]);
      const strip=e=>({file:e.module,line:e.number,tag:e.tag,owner:e.owner,calls:e.calls});
      const trials=events.filter(e=>e.tag==='trial').map(({data:d})=>[d.i,d.j,d.ranks[0][0],d.ranks[0][1],d.proposal,d.feature]);
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
      const [h,w,gray]=events[0].data.gray;
      const input={width:w,height:h,sha256:await digest(Uint8Array.from(atob(gray),c=>c.charCodeAt(0)))};
      const stops=await digest(new TextEncoder().encode(JSON.stringify(events)));
      return {last:log.at(-1),input,stops,events:events.map(strip),trials,
        paths:events.filter(e=>e.tag==='path').map(e=>e.data.path),
        final:events.at(-1)?.data};
    });
    assert.equal(result.last.type,'done','Unexpected error in '+id+' · '+result.last.reason);
    assert.deepEqual(result.last.data,result.final.rows);
    assert(result.events.every(e=>e.owner&&e.file&&e.line>0));
    fs.writeFileSync(path.join(dir,name+'-'+id+'.json'),JSON.stringify(result));
    report.cases.push({...record,operations:result.events.length,trials:result.trials.length,
      compact:result.final.compact,rows:result.last.data});
    console.log(name,id,result.events.length,result.trials.length,result.last.data.map(r=>r.text||r.box.join(',')).join(' | '));
  }
  assert.deepEqual(outbound,[]);
  // Playwright may try to disable service workers in a sandbox with opaque origin.
  assert.deepEqual(errors.filter(e=>!e.includes("Service worker is disabled because the context is sandboxed")),[]);
  fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
