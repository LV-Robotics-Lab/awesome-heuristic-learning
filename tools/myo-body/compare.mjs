// Real WebAssembly loop and real Python. Native observation tapes are loaded
// only in this test, never in the gallery. No live account or WebGL needed.
import {open} from './server.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

async function inWorker(site){
  try{
    const {load}=await import(site+'/lab/myo-body/index.js');
    const {Runner}=await import(site+'/lab/runner.js');
    const task=await load({check:true}),{code,data}=task;
    const runner=new Runner(task);
    const diff=(a,b)=>{
      if(a.length!==b.length)throw Error('Unequal vector lengths');
      let d=0;
      for(let i=0;i<a.length;i++)d=Math.max(d,Math.abs(a[i]-b[i]));
      if(!Number.isFinite(d))throw Error('Nonfinite delta');
      return d;
    };
    const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
    postMessage({ready:true,numpy:code.config.numpy});
    onmessage=async({data:r})=>{
      try{
        const mode=r.group==='fixed'?'fixed':'random',seed=Number(r.seed),policy=r.policy,step=1435;
        const tape=await (await fetch(site+'/inputs/'+mode+'-'+policy+'-'+seed+'.bin')).arrayBuffer();
        const goal=new Float64Array(tape,0,3),ref=new Float32Array(tape,24);
        if(await sha(tape)!==r.sha256||ref.length!==step*Number(r.native_steps))throw Error('Invalid native input');
        const stats={target_m:0,same_cmd:0,same_changes:0,start_obs:0,loop_cmd:0,excitation:0,activation:0,
          tip_mm:0,error_mm:0,root_mm:0,head_mm:0,contact_count_changes:0,upright_changes:0,hit_changes:0,first_cmd:null,first_hit:null};
        const add=(k,x)=>{stats[k]=Math.max(stats[k],x)};
        // Same *native* input history. This instance invokes the author's
        // untransformed Python directly. No simulator steps occur here.
        runner.reset({mode,seed,policy});
        stats.target_m=diff(code.goal,goal);
        for(let a=0;a<ref.length;a+=step){
          const cmd=code.sameInput(ref.subarray(a,a+360));
          const d=diff(cmd,ref.subarray(a+360,a+714));
          if(d>0)stats.same_changes++;
          add('same_cmd',d);
        }
        // Reset both instances. The instrumented policy now reads live
        // WASM observations. advance() compares each of its outputs to the
        // second uninstrumented policy on the very same WASM observations.
        runner.reset({mode,seed,policy});
        stats.start_obs=diff(code.obs,ref.subarray(0,360));
        const lines={},callCounts={};
        let n=0;
        while(!runner.done){
          while(runner.next()){}
          if(++n>100)throw Error('Exceeded 100 steps');
          const a=(n-1)*step,s=task.measure();
          if(n!==s.n)throw Error('Clock mismatch');
          if(a<ref.length){
            const d=diff(code.action,ref.subarray(a+360,a+714));
            if(d)stats.first_cmd??=n;
            add('loop_cmd',d);
            add('excitation',diff(data.ctrl,ref.subarray(a+714,a+1068)));
            add('activation',diff(data.act,ref.subarray(a+1074,a+1428)));
            add('tip_mm',1000*diff(code.obs.subarray(0,3),ref.subarray(a+1068,a+1071)));
            add('error_mm',Math.abs(1000*s.metric-ref[a+1429]));
            add('root_mm',1000*Math.abs(s.root-ref[a+1431]));
            add('head_mm',1000*Math.abs(s.head-ref[a+1432]));
            if(s.upright!==Boolean(ref[a+1430]))stats.upright_changes++;
            if(data.ncon!==ref[a+1433])stats.contact_count_changes++;
            if(s.hit!==Boolean(ref[a+1428])){
              stats.hit_changes++;stats.first_hit??=n;
            }
          }
          for(const op of runner.ops){
            lines[op.line]=(lines[op.line]||0)+1;
            const name=op.owner.split(' › ').at(-1);
            callCounts[name]=(callCounts[name]||0)+1;
          }
        }
        const s=task.measure();
        if(![...task.detail().reach.wrap].every(Number.isFinite))throw Error('Bad tendon points');
        const row={browser_steps:n,browser_complete:+s.complete,browser_fault:+s.fault,browser_success:+s.success,
            browser_peak_point_mm:s.complete?s.peak.toFixed(5):'',browser_below20:+s.strict,...stats};
        postMessage({row,lines,callCounts});
      }catch(e){postMessage({error:String(e.stack||e)})}
    };
  }catch(e){postMessage({error:String(e.stack||e)})}
}

const dir=resolve(process.argv[2]||'native');
const out=resolve(process.argv[3]||'browser');
const docs=process.env.DOCS||fileURLToPath(new URL('../../docs/',import.meta.url));
const [header,...records]=(await readFile(join(dir,'native.csv'),'utf8')).trim().split(/\r?\n/);
const csv=records.map(line=>{
  const x=line.split(',');
  return Object.fromEntries(header.split(',').map((k,i)=>[k,x[i]]));
});
const run=await open(docs,850,610,join(dir,'inputs'));
const {page,site}=run;
const results=[],lineHits={},callHits={};
const start=performance.now();
try{
  await mkdir(out,{recursive:true});
  await page.goto(site+'/empty.html');
  const loaded=await page.evaluate(async src=>{
    const url=URL.createObjectURL(new Blob(['('+src+')(location.origin)'],{type:'text/javascript'}));
    globalThis.myoCheck=new Worker(url,{type:'module'});
    myoCheck.addEventListener('message',()=>URL.revokeObjectURL(url),{once:true});
    globalThis.request=(msg,ms=45000)=>new Promise((resolve,reject)=>{
      const tm=setTimeout(()=>reject(Error('Timeout '+JSON.stringify(msg))),ms);
      myoCheck.onmessage=({data:m})=>{clearTimeout(tm);m.error?reject(Error(m.error)):resolve(m)};
      myoCheck.onerror=e=>{clearTimeout(tm);reject(Error(e.message||'Worker error'))};
      if(msg)myoCheck.postMessage(msg);
    });
    return request(null);
  },inWorker.toString());
  console.log(loaded);
  for(const r of csv){
    const {row,lines,callCounts}=await page.evaluate(req=>request(req),r);
    for(const [line,n] of Object.entries(lines))lineHits[line]=n+(lineHits[line]||0);
    for(const [name,n] of Object.entries(callCounts))callHits[name]=n+(callHits[name]||0);
    const {sha256,...metadata}=r;
    results.push({...metadata,...row});
    if(results.length===1||results.length%16===0||csv.length<12)
      console.log(results.length,r.seed,row.browser_success,row.browser_peak_point_mm,
        row.same_cmd,row.loop_cmd,row.error_mm,((performance.now()-start)/1000).toFixed(2)+' s');
  }
  assert.deepEqual(run.errors,[]);
  const report={
    browser:run.version,numpy:loaded.numpy,
    native:JSON.parse(await readFile(join(dir,'system.json'),'utf8')),
    operations:Object.keys(lineHits).length,suspensions:lineHits,owners:callHits,
    instrumentedTicks:results.reduce((a,r)=>a+r.browser_steps,0),
    nativeInputTicks:results.reduce((a,r)=>a+Number(r.native_steps),0)
  };
  for(const policy of ['feedback','open'])for(const group of ['random','fixed','extra']){
    const rows=results.filter(r=>r.group===group&&r.policy===policy);
    const sum=k=>rows.reduce((a,r)=>a+Number(r[k]),0);
    const max=k=>Math.max(...rows.map(r=>Number(r[k])));
    const mismatches=(a,b,k='success')=>rows.filter(r=>r[a+'_'+k]!==''&&
      Number(r[a+'_'+k])!==Number(r[b+'_'+k])).map(r=>Number(r.seed));
    const metrics=Object.fromEntries(['target_m','start_obs','same_cmd','loop_cmd','excitation','activation',
      'tip_mm','error_mm','root_mm','head_mm'].map(k=>[k,max(k)]));
    const scores={n:rows.length,success:{},below20:{}};
    for(const domain of ['author','native','browser']){
      if(domain==='author'&&group==='extra')continue;
      for(const k of ['success','below20'])scores[k][domain]=sum(domain+'_'+k);
    }
    report[group+'_'+policy]={...scores,authorNative:mismatches('author','native'),nativeBrowser:mismatches('native','browser'),
      strictNativeBrowser:mismatches('native','browser','below20'),nativeSameInputChanged:sum('same_changes'),
      hitChanges:sum('hit_changes'),standingChanges:sum('upright_changes'),contactChanges:sum('contact_count_changes'),incomplete:rows.length-sum('browser_complete'),faults:sum('browser_fault'),max:metrics};
    console.log(group,JSON.stringify(report[group+'_'+policy]));
  }
  const keys=Object.keys(results[0]);
  await writeFile(join(out,'episodes.csv'),[keys.join(','),...results.map(r=>keys.map(k=>r[k]).join(','))].join('\n')+'\n');
  await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2)+'\n');
}finally{await run.close()}
