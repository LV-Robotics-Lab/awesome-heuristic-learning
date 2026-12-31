// Drive the same generators and solver as the page, one trial at a time.
// Run on a local HTTP server. The optional fourth argument limits the seed set.
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,dest,upstream,subset='',policies='ours,base']=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!dest||!upstream)
  throw Error('Usage: node browser.mjs http://127.0.0.1:8000/ results.jsonl /path/to/365b.py [seed,seed] [ours,base]');
const drops=[...Array.from({length:128},(_,i)=>845230+i),...Array.from({length:256},(_,i)=>179201+i)];
const keys=new Set(existsSync(dest)?readFileSync(dest,'utf8').split('\n').filter(Boolean).map(line=>{
  const {variant,seed}=JSON.parse(line);return variant+'/'+seed;
}):[]);
const seeds=subset?subset.split(',').map(Number):drops;
const source=readFileSync(upstream);
const browser=await chromium.launch({
  executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-networking','--no-first-run','--disable-default-apps']
});
try{
  for(const variant of policies.split(',')){
    if(!['ours','base'].includes(variant))throw Error('Unknown policy');
    const pending=seeds.filter(s=>!keys.has(variant+'/'+s));
    if(!pending.length)continue;
    const page=await browser.newPage();
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url===base+'pen-qa.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>PenRehearsal QA</title>'});
      if(url===base+'media/sources/365b.py.txt')return route.fulfill({contentType:'text/plain',body:source});
      return url.startsWith(base)?route.continue():route.abort();
    });
    page.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(0,512))});
    await page.goto(base+'pen-qa.html');
    await page.evaluate(async ({kind,accelerate})=>{
      const {load}=await import('./lab/pen/rehearsal/index.js');
      const {Runner}=await import('./lab/runner.js');
      const grip=kind==='ours'?'rehearse':'rehearse-base';
      const task=await load({accelerate,signal:new AbortController().signal,options:{grip}});
      if(!accelerate&&task.mj.accelerated)throw Error('Expected software FMA');
      const runner=new Runner(task);
      function assert(pass,msg){if(!pass)throw Error(msg)}
      window.runDrop=async seed=>{
        runner.reset(seed);
        const initial=task.audit(),release=Array.from(initial.positions),start=performance.now();
        const counters={reads:0,base:0,probe:0,evaluate:0,first:null,steps:0};
        const samples={};
        const at=new Set([4,40,80,208,312,400,2000,12000]);
        let prior=null;
        assert(initial.eye===null&&initial.time===0&&!initial.rows,'Reset left stale state');
        while(!runner.done){
          if(!runner.next())continue;
          const op=runner.ops.at(-1);
          for(const {path,n} of op.calls||[]){
            if(path.endsWith(' › observe'))counters.reads+=n;
            if(path.endsWith(' › 365b.play'))counters.base+=n;
            if(path.endsWith(' › mj_step')){
              if(path.includes(' › test › ')){
                counters.probe+=n;
                if(!counters.first)counters.first=path;
              }else counters.evaluate+=n;
            }
          }
          const key=initial.state.key;
          if(key==='guess'||key==='step'||key==='sum'||key==='cmd'){
            const a=task.audit();
            assert(!a.time&&release.every((x,i)=>x===a.positions[i]),'Forecast touched scored hand');
            assert(op.owner.includes(' › test'),'Missing Python owner at '+key+' '+op.owner);
            if(key==='guess')assert(task.data.time===0,'Forecast did not reset');
            if(key==='step')assert(Math.abs(task.data.time-a.state.frame*.02)<1e-10,'Forecast timestamp');
          }
          if(key==='return'){
            assert(!task.data.time,'Returned on a shifted release');
            assert(release.every((x,i)=>x===task.data.qpos[22+i]),'Start mismatch');
          }
          if(key==='advance'){
            const n=++counters.steps;
            if(at.has(n))samples[n]=Array.from(task.data.qpos.subarray(22));
          }
          if(key==='write'||key==='cmd'){
            const r=task.detail().rehearsal;
            assert(r.row.every((x,i)=>x===task.data.ctrl[i*2]),'Displayed target differs from actuator');
            if(key==='write'){
              const a=task.audit();
              assert(r.row.every((x,i)=>x===a.rows[r.applied][i]),'Wrong control row');
            }
          }
          if(key==='release')prior=task.getObservation();
          if(prior)assert(prior===task.getObservation(),'Policy received another reading');
        }
        const {state,eye,tests,rows,score}=task.audit();
        const {choice,count,cases,phase,h,version,intro}=state;
        assert(counters.reads===1&&state.observations===1,'Incorrect sensor count');
        assert(counters.base===(kind==='ours'?2:1),'Missing upstream call');
        assert(counters.probe===tests.reduce((sum,test)=>sum+4*test[1],0),'Forecast steps differ');
        assert(counters.steps===score.steps&&counters.evaluate===score.steps,'Missing scored step');
        assert(!count||count===tests.length,'Wrong trial count');
        const buf=new Float64Array(rows.flat()).buffer;
        const commands=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),
          v=>v.toString(16).padStart(2,'0')).join('');
        return {seed,variant:kind,seconds:(performance.now()-start)/1000,version,fused:task.mj.accelerated,
          choice,count,cases,phase,h,tests,eye,release,commands,shape:[rows.length,22],intro,
          counters,samples,...score};
      };
      window.destroyPen=()=>task.destroy();
    },{kind:variant,accelerate:process.env.PEN_SCALAR!=='1'});
    const start=Date.now();
    for(const [i,seed] of pending.entries()){
      const row=await page.evaluate(s=>window.runDrop(s),seed);
      row.chrome=browser.version();
      appendFileSync(dest,JSON.stringify(row)+'\n');
      if(i<5||i===pending.length-1||(i+1)%16===0)
        console.log(variant,i+1,seed,row.choice,row.count,row.reason,row.turns.toFixed(7),((Date.now()-start)*.001).toFixed(2)+'s');
    }
    await page.evaluate(()=>window.destroyPen());
    await page.close();
  }
}finally{await browser.close()}
