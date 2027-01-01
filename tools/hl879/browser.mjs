// Compare live browser execution to the unfactored rules in the verified archive.
// Inputs cross the worker boundary. Expected results and logs stay in Node.
import {createRequire} from 'node:module';
import {readFileSync,existsSync,writeFileSync,appendFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [, ,base,reference,output]=process.argv;
const trials=readFileSync(reference,'utf8').trim().split('\n').map(JSON.parse);
const header='policy,task,layout,extra_mm,trial,seed,status,reads,moves,max_abs_delta,same_digest,browser_sha256,native_sha256\n';
if(!existsSync(output))writeFileSync(output,header);
const rows=readFileSync(output,'utf8').trim().split('\n').slice(1);
function rowKey({cfg:c,seed}){return [c.policy,c.task,c.layout,c.extra,c.trial,seed].join(',')}
rows.forEach((v,i)=>assert(v.startsWith(rowKey(trials[i])+',')));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/program-view/view.js',base).href);
  await page.evaluate(async()=>{
    const w=new Worker(new URL('worker.js?v=anu2',location.href),{type:'module'});
    window.send=m=>new Promise((res,rej)=>{
      w.onmessage=({data:d})=>d.type==='error'?rej(Error(d.why)):res(d);
      w.onerror=e=>rej(Error(e.message));
      w.postMessage(m);
    });
    window.source=(await send({type:'boot',id:'hl879'})).info.programs;
  });
  for(let i=rows.length;i<trials.length;i+=20){
    const slice=trials.slice(i,i+20);
    const observations=await page.evaluate(async cfgs=>{
      const out=[];
      for(const payload of cfgs){
        const a=(await send({type:'check',payload:{...payload,test:'plain'}})).value;
        const b=(await send({type:'check',payload:{...payload,test:'audit'}})).value;
        if(a.status!==b.status||a.digest!==b.digest||JSON.stringify(a.metrics)!==JSON.stringify(b.metrics))
          throw Error('Instrumented and plain runs differ '+JSON.stringify(payload));
        if(payload.layout!=='paired'||[0,9,249,499].includes(payload.trial)||a.status!=='pass'){
          let type='start',reads=0,moves=0,last;
          for(let batch=0;batch<30&&!last;batch++){
            const d=await send({type,seq:1,payload,count:128});
            type='next';
            for(const e of d.batch){
              if(!source[payload.policy][e.pos-1])throw Error('Missing source');
              if(e.cloud)reads++;
              if(e.target)moves++;
              if(e.last)last=e;
            }
          }
          if(!last||last.status!==a.status||last.digest!==a.digest||reads!==a.metrics.reads||moves!==a.metrics.moves)
            throw Error('Trace differs '+JSON.stringify([payload,reads,moves,a.metrics,last?.status]));
        }
        out.push(a);
      }
      return out;
    },slice.map(r=>r.cfg));
    for(const [j,r] of slice.entries()){
      const a=observations[j],key=rowKey(r);
      assert.equal(a.status,r.status,key);
      assert.deepEqual(a.metrics,r.metrics,key);
      assert.equal(a.log.length,r.log.length,key);
      let delta=0;
      for(const [k,row] of a.log.entries()){
        const other=r.log[k];
        assert.equal(row.length,other.length,key);
        for(const [l,x] of row.entries()){
          if(l<2)assert.equal(x,other[l],key);
          else delta=Math.max(delta,Math.abs(x-other[l]));
        }
      }
      assert(Number.isFinite(delta));
      appendFileSync(output,[key,JSON.stringify(r.status),r.metrics.reads,r.metrics.moves,delta,Number(a.digest===r.trace),a.digest,r.trace].join(',')+'\n');
    }
    if(i%200===0)console.log(i+slice.length,'/',trials.length);
  }
  console.log('Verified',trials.length);
}finally{await browser.close()}
