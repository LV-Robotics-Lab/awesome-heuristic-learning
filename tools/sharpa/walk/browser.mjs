// Recompute the gallery controller and MuJoCo in a fresh Chrome worker.
// Reference frames enter the measurement callback and a second, isolated
// same-input check only. The simulated controller always reads its own world.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,work,mode='default']=process.argv.slice(2);
if(!/^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/$/.test(site)||!work||!['default','scalar'].includes(mode))
  throw Error('node browser.mjs http://127.0.0.1:8000/ /path/to/scratch [scalar]');
const read=name=>JSON.parse(readFileSync(join(work,name)));
const plan=read('plan.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const identity=sha(Buffer.concat(['index.js','world.js','bridge.py.txt','digests.js','guide.js',
  'policies.js','controls.js','../../runner.js','../../calls.js'].map(
  f=>readFileSync(new URL('../../../docs/lab/sharpa/walk/'+f,import.meta.url)))));

async function probe(base,mode){
  const {world}=await import(base+'lab/sharpa/walk/world.js');
  const {interpreter,assemble}=await import(base+'lab/sharpa/walk/index.js');
  const {walkOptions}=await import(base+'lab/sharpa/walk/controls.js');
  const {Runner}=await import(base+'lab/runner.js');
  const signal=new AbortController().signal;
  const w=await world(signal,mode==='scalar'?false:undefined),create=await interpreter(signal);
  let current,policy;
  function require(ok,explain){if(!ok)throw Error(explain)}
  async function run({meta,b64,extra}){
    const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
    const refs=new Float64Array(bytes.buffer);
    const width=94,n=refs.length/width-1;
    require(n>0&&n<=1000&&Number.isInteger(n),'bad frame count');
    const {gait,setting,mu}=meta,open='AB'.includes(gait[0]);
    const options=walkOptions(new URLSearchParams({gait,walkMu:setting}));
    require(options.gait===gait&&mu===options.mu,'menu mismatch');
    if(current!==gait){
      policy?.dispose();policy=await create(gait);current=gait;
    }
    const error={},calls={},ops={};
    let paired=0,firstPose=null,firstCommand=null,firstGap=null;
    let forceSum=0,slipSum=0,flight=0,longest=0,stationary=0,minLoad=Infinity;
    let seen=0,visits=0,minProgress=Infinity,maxProgress=-Infinity,prev=0;
    const profile=[];
    function compare(name,v,offset){
      const a=typeof v==='number'?[v]:v;
      let value=error[name]||0;
      for(let j=0;j<a.length;j++){
        const diff=Math.abs(a[j]-refs[offset+j]);
        if(diff>value)value=diff;
        if(!Number.isFinite(diff))throw Error('nonfinite '+name);
      }
      error[name]=value;
    }
    function observe(s){
      const {tick:i,force,slip}=s;
      require(i===seen++,'missing physical state');
      if(i<=n){
        const start=width*i;
        compare('time',s.time,start);compare('qpos',s.qpos,start+1);compare('qvel',s.qvel,start+30);
        compare('ctrl',s.ctrl,start+58);compare('com',s.com,start+80);compare('clearance',s.z,start+83);
        compare('force',force,start+84);compare('slip',slip,start+89);
        if(firstPose===null&&error.qpos>1e-8)firstPose=i;
        if(firstCommand===null&&error.ctrl>1e-8)firstCommand=i;
        paired++;
      }
      let total=0;
      force.forEach((f,k)=>{slipSum+=f*slip[k];forceSum+=f;total+=f});
      if(total<.1){
        if(firstGap===null)firstGap=i;
        flight++;
      }
      minLoad=Math.min(minLoad,total);
      if(force.some((f,i)=>f>1&&slip[i]<.01))stationary++;
      if(i>0&&i%100===0){
        minProgress=Math.min(minProgress,s.x-prev);
        maxProgress=Math.max(maxProgress,s.x-prev);
        profile.push(s.x-prev);prev=s.x;
      }
    }
    const task=assemble({w,policy,options,zh:false,observe,withMeshes:false});
    const runner=new Runner(task);
    let tail=null;
    while(!runner.done){
      while(runner.next()){
        const op=runner.ops.at(-1);
        const key=op.line===0?'observe':policy.labels[op.line-1]?.[1]||
          ['validate','advance','measure','verdict'][op.line-1-policy.labels.length];
        ops[key]=(ops[key]||0)+1;
        if(key==='verdict')tail=op;
        for(const {path,n} of op.calls||[])calls[path]=(calls[path]||0)+n;
        if(++visits>40000)throw Error('overrun');
      }
      longest=Math.max(longest,runner.ops.length);
    }
    const end=w.stats(),k=end.tick;
    require(k===runner.count&&seen===k+1&&paired===Math.min(k,n)+1,'runner/solver mismatch');
    for(const step of ['observe','return','validate','advance','measure','verdict'])
      require(ops[step]===k,'missing '+step);
    for(const step of ['mj_step','mj_forward','validate'])
      require(calls['tick › Ground.step › '+step]===k,'missing '+step);
    for(const step of ['observe','measure','stop_test'])
      require(calls['tick › '+step]===k,'missing '+step);
    if(open)require(ops.row===k&&calls['tick › Policy.act › round']===k,'table trace');
    else{
      require(ops.initial===k&&ops['self.y']===1&&ops['self.base']===1&&ops.turn===k,'initial branch');
      require(calls['tick › Policy.act › ndarray.__matmul__']===k,'heading trace');
      require((ops['d+']||0)===(gait.startsWith('F')?k:0),'harmonic branch');
    }
    require(end.result!=='running'&&tail,'trial did not stop');
    const closed={x:end.x,y:end.y,dy:end.dy,clear:end.minZ,first:end.first,second:end.second,
      steps:k*10,reason:end.fault,result:end.result,ok:end.result==='review',
      slip:slipSum/Math.max(1,forceSum),anchor:stationary/seen,
      flight:flight/seen,firstGap,minLoad,
      oneSecond:profile.length?{min:minProgress,max:maxProgress}:null};
    // Replay only the *inputs* into a new policy. No solver step is requested
    // here, and the program receives no future target, outcome or friction.
    policy.init();
    const names=['thumb','index','middle','ring','pinky'];
    let exact=0,within=0,max=0;
    for(let i=0;i<n;i++){
      const start=i*width;
      const slice=(offset,count)=>Array.from(refs.subarray(start+offset,start+offset+count));
      const support=extra[i]??Object.fromEntries(names.map((k,j)=>[k,refs[start+84+j]]));
      const it=policy.perform({time:refs[start],qpos:slice(1,29),qvel:slice(30,28),ctrl:slice(58,22),support});
      let result;
      do{result=it.next()}while(!result.done);
      const ctrl=result.value;
      require(ctrl.length===22,'target size');
      const diff=Math.max(...ctrl.map((x,k)=>Math.abs(x-refs[start+width+58+k])));
      if(!Number.isFinite(diff))throw Error('invalid matched control');
      max=Math.max(max,diff);
      if(diff===0)exact++;
      if(diff<=1e-12)within++;
    }
    return {solver:w.fast?'fused':'scalar',same:{n,exact,within,max},
      closed,paired,firstPose,firstCommand,error,calls,ops,visits,longest,tail:tail.value};
  }
  self.onmessage=async e=>{
    try{postMessage(await run(e.data))}catch(err){postMessage({errorText:String(err.stack||err)})}
  };
  postMessage({ready:true});
}

const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-gpu','--js-flags=--single-threaded']});
try{
  const context=await browser.newContext({serviceWorkers:'block'});
  const errors=[],chrome=browser.version();
  const path=site+'lab/sharpa/walk/probe-worker.js';
  await context.route(path,route=>route.fulfill({contentType:'text/javascript',
    body:'('+probe.toString()+')('+JSON.stringify(site)+','+JSON.stringify(mode)+').catch(e=>postMessage({errorText:String(e.stack||e)}));'}));
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(site+'lab/sharpa/walk/bridge.py.txt');
  await page.evaluate(async path=>{
    const worker=new Worker(path,{type:'module'});
    self.query=data=>new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('Probe timed out')),180000);
      worker.onerror=e=>{clearTimeout(timer);fail(Error(e.message))};
      worker.onmessage=e=>{
        clearTimeout(timer);
        if(e.data.errorText)fail(Error(e.data.errorText));
        else ok(e.data);
      };
      if(data)worker.postMessage(data);
    });
    if(!(await self.query()).ready)throw Error('Worker failed to load');
  },path);
  const start=Date.now();
  let i=0;
  // Keep each version together. All runs start from stand with a new
  // Policy(), while the worker can reuse the already verified Python text.
  const order=Array.from(new Set(plan.items.map(row=>row.gait)));
  for(const meta of plan.items.slice().sort((a,b)=>order.indexOf(a.gait)-order.indexOf(b.gait))){
    i++;
    const {key}=meta,ref=read(key+'.native.json'),raw=readFileSync(join(work,key+'.f64'));
    assert.equal(sha(raw),ref.sha256);assert.deepEqual(meta,ref.meta);
    const target=join(work,key+(mode==='scalar'?'.scalar':'.chrome')+'.json');
    const env={chrome,identity,mode,reference:ref.sha256};
    if(existsSync(target)&&JSON.stringify(JSON.parse(readFileSync(target)).env)===JSON.stringify(env))continue;
    const report=await page.evaluate(payload=>self.query(payload),
      {meta,b64:raw.toString('base64'),extra:ref.extra});
    assert.deepEqual(errors,[]);
    writeFileSync(target+'.tmp',JSON.stringify({env,meta,...report},null,2)+'\n');
    renameSync(target+'.tmp',target);
    console.log(i+'/'+plan.items.length,key,report.solver,report.same.max,report.closed.result,
      report.closed.x.toFixed(6),report.closed.y.toFixed(6),report.paired,
      'Δx',Math.abs(ref.native.x-report.closed.x).toExponential(2),
      ((Date.now()-start)/1000).toFixed(1)+'s');
  }
}finally{await browser.close()}
