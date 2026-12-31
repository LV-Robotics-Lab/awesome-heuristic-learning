// Native targets are read by Node alone. Chrome starts with the single
// observation from eval.drop and calls the pinned Python play() once.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const [site,upstream,folder,lim]=process.argv.slice(2);
const root=new URL(site);
assert(['localhost','127.0.0.1'].includes(root.hostname));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer',
  '--disable-background-networking','--disable-extensions','--disable-sync','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const isolated=new URL('pen-input-test.html',root);
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==root.origin)return r.abort();
    if(u.href===isolated.href)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Pen inputs</title>'});
    if(/\/media\/sources\/(1000b|365b)\.py\.txt$/.test(u.pathname))
      return r.fulfill({contentType:'text/plain',body:readFileSync(join(upstream,u.pathname.split('/').at(-1).slice(0,-4)))});
    return r.continue();
  });
  await page.goto(isolated.href);
  const python=await page.evaluate(async()=>{
    const lib=await import('./lab/pen/reach/source.js');
    const {signal}=new AbortController();
    const [python,lookup]=await Promise.all([lib.controller(signal),lib.releases(signal)]);
    const [before,after]=await Promise.all(['reach-base','reach'].map(key=>python.open(lib.plan(key))));
    globalThis.angles=(first,n)=>{
      const output=new Float64Array(n*144*22);
      let offset=0;
      for(let i=first;i<first+n;i++){
        const cfg=lib.plan(i>=1024?'reach-wide':'reach');
        const {eye}=lookup(cfg,cfg.first+(i>=1024?i-1024:i));
        for(const fn of [before,after]){
          const answer=fn.run(eye);
          for(const row of answer.rows){
            output.set(row,offset);offset+=row.length;
          }
        }
      }
      if(offset!==output.length)throw Error('Incorrect target count');
      return new Uint8Array(output.buffer).toBase64();
    };
    return python.version;
  });
  const ref=readFileSync(join(folder,'commands.bin'));
  assert.equal(ref.byteLength,1536*144*22*8);
  const stats=[];
  for(const [first,n,mm] of [[0,1024,16],[1024,512,17.6]]){
    const records=['365b','1000b'].map(program=>({program,mm,seeds:0,commands:0,exact:0,maxAbs:0}));
    const end=first+Math.min(n,lim?+lim:n);
    for(let start=first;start<end;start+=16){
      const count=Math.min(16,end-start);
      const packet=await page.evaluate(([a,b])=>globalThis.angles(a,b),[start,count]);
      const web=Buffer.from(packet,'base64');
      assert.equal(web.byteLength,count*144*22*8);
      for(let i=0;i<count;i++){
        for(const item of records)item.seeds++;
        for(let tick=0;tick<144;tick++){
          const item=records[+(tick>=48)];
          let diff=0;
          for(let j=0;j<22;j++){
            const a=((i*144+tick)*22+j)*8,b=start*144*22*8+a;
            diff=Math.max(diff,Math.abs(web.readDoubleLE(a)-ref.readDoubleLE(b)));
          }
          assert(Number.isFinite(diff));
          item.commands++;if(!diff)item.exact++;
          item.maxAbs=Math.max(item.maxAbs,diff);
        }
      }
      if((start-first+count)%256===0)console.log(mm,start-first+count);
    }
    console.log(records);
    stats.push(...records);
  }
  writeFileSync(join(folder,'controls.json'),JSON.stringify({chrome:browser.version(),python,stats},null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
