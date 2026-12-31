// Real WebAssembly loop and real Python. Native observation tapes are loaded
// only in this test, never in the gallery. No live account or WebGL needed.
import {open} from './server.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

async function inWorker(site){
  try{
    const {load}=await import(site+'/lab/myo-arm/index.js');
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
        const index=r.group==='demo'?-1:+r.index,path=r.shape,policy=r.mode,sigma=+r.noise;
        const n=+r.steps,k=n+150,practice=policy==='rehearsed';
        const tape=await (await fetch(site+'/inputs/'+r.key+'.bin')).arrayBuffer();
        if(await sha(tape)!==r.sha256)throw Error('Invalid native input');
        let off=0;
        function read(len,T=Float64Array){
          const a=new T(tape,off,len);off+=a.byteLength;return a;
        }
        const ref=read(3*(n+1)),z=read(3*n),tip=read(3*(k+1));
        const prior=read(practice?3*9*n:0);
        const qpos=read(18*(k+1),Float32Array),act=read(50*(k+1),Float32Array);
        const u=read(50*k,Float32Array),cmd=read(practice?50*9*n:0,Float32Array);
        if(off!==tape.byteLength)throw Error('Native array shape mismatch');
        const stats={same_cmd:0,same_changes:0,setup_mm:0,loop_cmd:0,qpos_rad:0,activation:0,
          tip_mm:0,error_mm:0,hit_changes:0,trial_mm:0,trial_cmd:0,first_hit:null};
        const add=(k,x)=>{stats[k]=Math.max(stats[k],x)};
        runner.reset({path,index,policy,sigma});
        stats.ref_mm=1000*diff(task.measure().ref,ref);
        // Plain Python, identical native input tips. Rehearsed execution
        // receives native z; all nine live trials are checked separately.
        const same=code.sameInput(tip,z);
        stats.same_cmd=diff(same,u);
        for(let i=0;i<k;i++){
          if(diff(same.subarray(i*50,i*50+50),u.subarray(i*50,i*50+50)))stats.same_changes++;
        }
        runner.reset({path,index,policy,sigma});
        const lines={},callCounts={};
        let scored=0,rehearsed=0;
        function mm(a,b,i){
          return 1000*Math.hypot(a[0]-b[i],a[1]-b[i+1],a[2]-b[i+2]);
        }
        while(!runner.done){
          while(runner.next()){}
          const s=task.measure();
          if(s.total>k+(practice?150+9*n:0))throw Error('Unexpected extra integration');
          if(s.stage==='score'&&!s.row){
            const i=scored++;
            if(i!==s.n-1)throw Error('Scoring index');
            add('loop_cmd',diff(code.action,u.subarray(50*i,50*i+50)));
            add('qpos_rad',diff(Float32Array.from(data.qpos),qpos.subarray(18*i+18,18*i+36)));
            add('activation',diff(Float32Array.from(data.act),act.subarray(50*i+50,50*i+100)));
            add(i<150?'setup_mm':'tip_mm',mm(s.tip,tip,3*i+3));
            if(i>=150){
              const j=i-149,e=mm(tip.subarray(3*i+3),ref,3*j);
              add('error_mm',Math.abs(1000*s.metric-e));
              if((e<12.5)!==s.hit){stats.first_hit??=j;stats.hit_changes++}
            }
          }else if(s.stage==='trial'){
            const i=rehearsed++;
            if(i!==n*(s.round-1)+s.j-1)throw Error('Rehearsal index');
            add('trial_mm',mm(s.tip,prior,3*i));
            add('trial_cmd',diff(code.action,cmd.subarray(50*i,50*i+50)));
          }
          for(const op of runner.ops){
            lines[op.line]=(lines[op.line]||0)+1;
            const name=op.owner.split(' › ').at(-1);
            callCounts[name]=(callCounts[name]||0)+1;
          }
        }
        const s=task.measure();
        if(![...task.detail().reach.wrap].every(Number.isFinite))throw Error('Bad tendon points');
        if(scored!==k||rehearsed!==(practice?9*n:0)||s.j!==n||
           !s.row||s.row.noise!==sigma||s.row.mode!==policy||s.row.shape!==path||
           Math.abs(s.row.peak_mm-s.peak)>1e-10||code.fault[0])throw Error('Incomplete trial');
        const row={browser_steps:s.total,browser_best:s.bestRound,browser_success:s.row.success,
          browser_mean_mm:s.row.mean_mm,browser_rmse_mm:s.row.rmse_mm,
          browser_p95_mm:s.row.p95_mm,browser_peak_mm:s.row.peak_mm,
          browser_percent_inside:s.row.percent_inside,...stats};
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
    const filename=join(out,r.key+'.json');
    let saved;
    if(process.env.RESUME==='1'){
      try{saved=JSON.parse(await readFile(filename,'utf8'))}catch{}
    }
    if(saved?.sha!==r.sha256||saved?.version!==run.version){
      saved={sha:r.sha256,version:run.version,...await page.evaluate(req=>request(req),r)};
      await writeFile(filename,JSON.stringify(saved)+'\n');
    }
    const {row,lines,callCounts}=saved;
    for(const [line,n] of Object.entries(lines))lineHits[line]=n+(lineHits[line]||0);
    for(const [name,n] of Object.entries(callCounts))callHits[name]=n+(callHits[name]||0);
    const {sha256,...metadata}=r;
    results.push({...metadata,...row});
    if(results.length===1||results.length%16===0||csv.length<12)
      console.log(results.length,r.key,row.browser_success,row.browser_peak_mm,
        row.same_cmd,row.loop_cmd,row.error_mm,((performance.now()-start)/1000).toFixed(2)+' s');
  }
  assert.deepEqual(run.errors,[]);
  const report={
    browser:run.version,numpy:loaded.numpy,
    native:JSON.parse(await readFile(join(dir,'system.json'),'utf8')),
    operations:Object.keys(lineHits).length,suspensions:lineHits,owners:callHits,
    instrumentedTicks:results.reduce((a,r)=>a+r.browser_steps,0),
    nativeInputTicks:results.reduce((a,r)=>a+Number(r.steps)+150,0)
  };
  for(const policy of ['direct','feedback','rehearsed'])for(const group of ['demo','benchmark']){
    for(const sigma of group==='demo'?[0]:[0,.01]){
      const rows=results.filter(r=>r.group===group&&r.mode===policy&&+r.noise===sigma);
      if(!rows.length)continue;
      const sum=k=>rows.reduce((a,r)=>a+Number(r[k]),0);
      const max=k=>Math.max(...rows.map(r=>Number(r[k])));
      const mismatches=(a,b)=>rows.filter(r=>+r[a+'_success']!==+r[b+'_success']).map(r=>r.key);
      const scores=Object.fromEntries(['author','native','browser'].map(k=>[k,sum(k+'_success')]));
      const metrics=Object.fromEntries(['same_cmd','ref_mm','loop_cmd','setup_mm','activation','qpos_rad',
        'tip_mm','error_mm','trial_mm','trial_cmd'].map(k=>[k,max(k)]));
      const tag=group+'_'+policy+'_'+sigma;
      report[tag]={n:rows.length,success:scores,authorNative:mismatches('author','native'),
        nativeBrowser:mismatches('native','browser'),nativeInputChanges:sum('same_changes'),
        sampleVerdictChanges:sum('hit_changes'),steps:sum('steps'),max:metrics};
      console.log(tag,JSON.stringify(report[tag]));
    }
  }
  const keys=Object.keys(results[0]);
  await writeFile(join(out,'episodes.csv'),[keys.join(','),...results.map(r=>keys.map(k=>r[k]).join(','))].join('\n')+'\n');
  await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2)+'\n');
}finally{await run.close()}
