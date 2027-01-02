// Use the gallery's worker and a local HTTP server rooted at docs/.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');

const base=new URL(process.argv[2]||'http://127.0.0.1:8080/');
const native=JSON.parse(fs.readFileSync(path.join(__dirname,'native.json'),'utf8'));
const output=process.argv[3]||path.join(__dirname,'browser.json');
const root=new URL('lab/frontier-program/',base);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,
    args:['--disable-extensions','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']});
  try{
    const p=await b.newPage();
    await p.goto(new URL('study.json',root).href);
    await p.evaluate(url=>{
      const w=new Worker(url,{type:'module'});
      let token=0;
      window.run=(key,index,count)=>new Promise((resolve,reject)=>{
        w.onmessage=({data})=>{
          if(data.loaded)return;
          if(data.token!==token||data.error)reject(Error(data.error||'Invalid batch reply'));
          else resolve(data);
        };
        w.onerror=e=>reject(Error(e.message));
        w.postMessage({token:++token,key,index,count});
      });
    },new URL('worker.js',root).href);
    const report={revision:native.revision,observer:native.observer,chrome:b.version(),
      episodes:0,rejected:0,sources:{}};
    for(const [key,r] of Object.entries(native.sources)){
      const row=report.sources[key]={};
      for(const ref of r.panels||[{start:0,count:1}]){
        const {audit,python}=await p.evaluate(([k,i,n])=>window.run(k,i,n),[key,ref.start,ref.count]);
        report.python=python;
        if(r.error){
          assert.deepEqual(audit,r);
          row.error=audit.error;
          report.rejected++;
        }else{
          assert.equal(audit.rows.length,ref.count);
          assert.equal(audit.digest,ref.digest,key+' at map '+ref.start);
          assert.equal(audit.rows.reduce((n,row)=>n+row.moves,0),ref.moves);
          assert.equal(audit.rows.reduce((n,row)=>n+row.decisions,0),ref.decisions);
          const reward=audit.rows.reduce((s,x)=>s+x.reward,0)/ref.count;
          assert(Math.abs(reward-ref.reward)<1e-14);
          (row.digests??=[]).push(audit.digest);
          report.episodes+=ref.count;
        }
      }
      console.log(key.slice(0,7),report.episodes,'episodes',report.rejected,'rejections');
    }
    assert.equal(report.episodes,native.episodes);
    assert.equal(report.rejected,native.rejected);
    fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
