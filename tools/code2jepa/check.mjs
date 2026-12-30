// Run every command in Chrome, then compare it with unmodified CPython on
// exactly the observation the browser read. No actions are fed to simulation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [program,probePath,site='http://127.0.0.1:4198/',out='browser.json']=process.argv.slice(2);
if(!program||!probePath)throw Error('Supply original code2jepa.py and results/probes/rows.jsonl');
const raw=readFileSync(program),bytes=readFileSync(probePath);
const sha=data=>createHash('sha256').update(data).digest('hex');
const sourceDigest=sha(raw),rowsDigest=sha(bytes);
assert.equal(sourceDigest,'07a380b1d2962cd1d71981f16c9c22088e6b36819f3b35501c185fb4a6939d78');
assert.equal(rowsDigest,'b8fbff0a90990b1eb53b969bed2d94a13c2f5564fcb86f7c18f0542b708bc563');
const peers=bytes.toString('utf8').trim().split('\n').map(s=>JSON.parse(s)).filter(r=>r.name==='evan');
assert.equal(peers.length,500);
const native=JSON.parse(readFileSync(new URL('native.json',import.meta.url)));
assert.equal(native.program_sha256,sourceDigest);
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--renderer-process-limit=1','--disable-background-timer-throttling']});
try{
  const page=await browser.newPage();
  const url=new URL('code2jepa-test.html',site).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Contact tests</title>'}));
  await page.route(new URL('media/sources/code2jepa.py',site).href,r=>r.fulfill({body:raw}));
  await page.goto(url);
  const info=await page.evaluate(async()=>{
    const [{default:init},{verified},{controller},{run},{Runner}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/code2jepa/controller.js'),
      import('./lab/code2jepa/index.js'),import('./lab/runner.js')
    ]);
    const response=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const mj=await init({wasmBinary}),py=await controller();
    const ensure=(ok,label)=>{if(!ok)throw Error(label)};
    window.roll=({task,seed})=>{
      const experiment=run(mj,{task,seed,offset:[0,0]},py,en=>en);
      const runner=new Runner(experiment),{keys:K,sim,data}=experiment;
      const inputs=[],suspensions=new Set(),seen=new Set(),calls=new Set();
      let advanced=0,ops=0,expected=0,pushCount=0,clearCount=0;
      try{
        while(!runner.done){
          const time=data.time,q=data.qpos.slice();
          if(!runner.next())continue;
          ops++;
          const {line}=runner.event,previous=runner.ops.at(-1);
          const entries=previous.calls??[];
          if(line===K.advance){
            const reads=entries.filter(e=>e.path.endsWith(' › mj_step'));
            ensure(reads.reduce((s,e)=>s+e.n,0)===10,'Wrong substep count');
            ensure(Math.abs(data.time-time-.02)<1e-12,'Wrong command time');advanced++;
          }else{
            ensure(data.time===time&&q.every((x,i)=>data.qpos[i]===x),'Moved outside integration row');
          }
          if(line===K.act){
            const s=experiment.detail();
            ensure(s.python.step===expected++,'Duplicated or missed Python call');
            ensure(entries.some(e=>e.path.endsWith(' › act')),'Missing CPython callback');
            for(const entry of entries)calls.add(entry.path);
            for(const l of s.python.lines)seen.add(l);
            if(s.active.line)suspensions.add(s.active.line);
            inputs.push([s.observed,s.hands]);
          }
          if(line===K.force)pushCount++;
          if(line===K.clear)clearCount++;
        }
        ensure(advanced===expected&&advanced===sim.tick,'Decision count mismatch');
        ensure(pushCount===clearCount&&pushCount===(task==='push'?2:0),'Force trace mismatch');
        ensure(sim.final&&runner.event.line===K.score,'No local check');
        return {result:sim.final,ops,inputs,lines:[...seen].sort((a,b)=>a-b),
          paths:[...calls],suspended:[...suspensions].sort((a,b)=>a-b)};
      }finally{sim.destroy()}
    };
    // The independent jepa-rgb probe uses synthetic translations only. Its
    // reference coordinates and success flags never enter this function.
    window.probe=({task,origin,shift})=>{
      const response=shifted=>{
        py.begin(task);
        for(let i=0;i<=120;i++){
          const move=shifted&&(task!=='push'||i>=15);
          const [x,y]=origin.map((v,j)=>(v+(move?shift[j]:0))/1000);
          const n=['letters','push'].includes(task)?4:2;
          const observation=task==='cube'?[x-.031,y+.018]:[Array.from({length:n},(_,j)=>
            [-.158+.098*j+x,.073+y,.01,.1,-.138+.092*j,-.114]),-1.2];
          const {hands}=py.act(observation,i);
          if(task==='cube'&&i===60)return [0,1].map(j=>500*(hands[0][j]+hands[1][j]));
          if(task!=='cube'&&hands[0][2]<=.01001)return hands[0].slice(0,2).map(x=>1000*x);
        }
        throw Error('No first response');
      };
      return [response(false),response(true)];
    };
    return {mj:mj.mj_versionString(),bytes:new TextEncoder().encode(py.raw).length};
  });
  assert.deepEqual(info,{mj:'4.2.0',bytes:3517});
  const runs=[],meta={},compare=fileURLToPath(new URL('reference.py',import.meta.url));
  const jobs=native.runs.filter(r=>!process.env.QUICK||r.seed===0);
  let decisions=0,max_abs=0,verdicts=0,reasons=0,calls=0;
  for(const row of jobs){
    const {task,seed}=row;
    const got=await page.evaluate(o=>window.roll(o),{task,seed});
    const {result,inputs,lines,paths,suspended,ops}=got;
    assert.equal(row.ticks,result.ticks);
    const nativeCheck=spawnSync(process.env.PYTHON||'python3',[compare,program,'--check-commands'],
      {encoding:'utf8',maxBuffer:1e7,input:JSON.stringify([task,inputs])+'\n'});
    if(nativeCheck.status!==0)throw Error(nativeCheck.stderr);
    const audit=JSON.parse(nativeCheck.stdout);
    assert.equal(audit.commands,row.ticks);
    assert.ok(audit.max_abs<1e-11,'Different program response');
    if(task==='push')assert.ok(suspended.includes(76)&&lines.includes(74),'Recovery branch untested');
    if(task==='bud')assert.ok(suspended.includes(54),'Lid branch untested');
    if(task==='cube')assert.ok(lines.includes(18)&&lines.includes(19),'Second detection untested');
    calls+=ops;decisions+=audit.commands;max_abs=Math.max(max_abs,audit.max_abs);
    verdicts+=Number(row.passed===result.passed);reasons+=Number(row.reason===result.reason);
    if(!seed)meta[task]={lines,paths,suspended};
    runs.push({...result,ops,max_command_error:audit.max_abs});
    console.log(task,seed,'Chrome',result.reason,'native',row.reason,'commands',audit.commands,audit.max_abs);
  }
  const probes={};
  for(const kind of ['letters','push','cube','marker','bud']){
    const input=peers.filter(r=>r.task===kind).slice(0,process.env.QUICK?1:100);
    const actual=await page.evaluate(rows=>rows.map(window.probe),input.map(({task,origin,shift})=>({task,origin,shift})));
    let error=0,residual=0,tracked=0;
    for(const [i,[a,b]] of actual.entries()){
      const row=input[i];
      const distance=(x,y)=>Math.hypot(x[0]-y[0],x[1]-y[1]);
      error=Math.max(error,distance(a,row.a),distance(b,row.b));
      const e=distance(b.map((x,j)=>x-a[j]),row.shift);
      residual=Math.max(residual,e);tracked+=Number(e<=2.5);
    }
    assert.ok(error<1e-9&&tracked===input.length);
    probes[kind]={pairs:input.length,tracked,largest_difference_mm:error,largest_residual_mm:residual};
    console.log('Probe',kind,probes[kind]);
  }
  const summary={fixture:native.fixture,program_sha256:sourceDigest,chrome:browser.version(),mujoco:info.mj,
    decisions,max_abs,operations:calls,verdicts,reasons,rows_sha256:rowsDigest,probes,meta,runs};
  console.log({decisions,max_abs,calls,verdicts,reasons});
  writeFileSync(out,JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
