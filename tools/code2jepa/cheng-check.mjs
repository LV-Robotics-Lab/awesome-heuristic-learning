// Run real commands and contacts in Chrome. Recompute the complete play()
// call sequence in CPython on the very same geometry, including all motions.
// Raw observations and actions live only for this test.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [site='http://127.0.0.1:4198/',out='cheng-browser.json']=process.argv.slice(2);
const native=JSON.parse(readFileSync(new URL('cheng-native.json',import.meta.url)));
const program=fileURLToPath(new URL('../../docs/lab/cheng/play.py.txt',import.meta.url));
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--renderer-process-limit=1','--disable-background-timer-throttling']});
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  const url=new URL('cheng-test.html',site).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>999 B contact tests</title>'}));
  await page.goto(url);
  const info=await page.evaluate(async()=>{
    const [{default:init},{verified},{policy,run},{Runner},{digest}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/code2jepa/cheng.js'),
      import('./lab/runner.js'),import('./lab/cheng/source.js')
    ]);
    const response=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const mj=await init({wasmBinary}),py=await policy(),source=py.raw.split('\n');
    const ensure=(ok,label)=>{if(!ok)throw Error(label)};
    window.roll=({task,seed,nudge,offset=[0,0]})=>{
      const app=run(mj,{task,seed,offset},py);
      const runner=new Runner(app),{keys:K,sim,data}=app;
      const {scene:{home,n,p}}=sim;
      const views=[],calls=[],ctrl=[],paths=new Set(),lines=new Set(),waits=new Set();
      sim.onRead=g=>views.push(g);
      sim.onCall=row=>calls.push(row);
      let operations=0,advanced=0,pushes=0,cleared=0,dbscan=0,held=0,dispatches=0;
      const spans=new Set();
      try{
        while(!runner.done){
          const time=data.time,q=data.qpos.slice(),old=data.ctrl.slice();
          if(!runner.it&&nudge===sim.tick)sim.queue();
          if(!runner.next())continue;
          operations++;
          const {line}=runner.event,entries=runner.ops.at(-1).calls??[];
          const pathsTo=name=>entries.filter(e=>e.path.endsWith(' › '+name)).reduce((s,e)=>s+e.n,0);
          const snap=app.detail();
          if(line===K.advance){
            ensure(pathsTo('mj_step')===10,'Wrong substep count');
            ensure(Math.abs(data.time-time-.02)<1e-12,'Wrong command time');advanced++;
          }else{
            ensure(data.time===time&&q.every((x,i)=>data.qpos[i]===x),'Moved outside integration row');
          }
          if(line===K.target){
            ensure(pathsTo('ctrl.set')===1,'Missing actuator write');
            ctrl.push(Array.from(data.ctrl));
          }else ensure(old.every((x,i)=>data.ctrl[i]===x),'Target write out of order');
          if(line===K.resume){
            dispatches++;
            ensure(snap.python.step===sim.tick,'Python resumed at wrong tick');
            ensure(pathsTo('play')===1,'No CPython frame');
            dbscan+=pathsTo('sklearn.cluster.dbscan');
            for(const e of entries)paths.add(e.path);
            for(const l of snap.python.lines)lines.add(l);
            if(snap.active){
              const {name,line:l,start,end}=snap.active,excerpt=source[l-1].slice(start,end);
              ensure(excerpt.startsWith(name+'(')&&excerpt.endsWith(')'),'Invalid source position '+JSON.stringify(snap.active)+' '+excerpt);
              ensure(pathsTo(name)===1,'Missing callback '+name);
              waits.add(l);spans.add(l+' '+excerpt);
            }
          }else ensure(!pathsTo('play')&&!pathsTo('sklearn.cluster.dbscan'),'Spurious policy call');
          if(line===K.surface)ensure(pathsTo('mj_fwdPosition')===1,'Wrong sensor inputs');
          if(line===K.scan){
            ensure(snap.cloud.tick===sim.tick&&snap.cloud.image.length>0,'Missing observation');
            ensure(pathsTo('scan')===1&&snap.active.name==='C','Wrong observation call');
          }
          if(line===K.sample){
            ensure(pathsTo('Motion.sample')===1&&snap.active.j<=snap.active.n,'Invalid motion step');
            if(snap.active.j>1)ensure(snap.python===null,'Stale Python events during interpolation');
          }
          if(line===K.hold){held++;ensure(!snap.active,'Stale callback while settling')}
          if(line===K.force)pushes++;
          if(line===K.clear)cleared++;
        }
        ensure(advanced===sim.tick&&advanced===ctrl.length&&held===40,'Command count mismatch');
        ensure(views.length===sim.scans.length&&calls.length===dispatches-1,'Callback count mismatch');
        ensure(pushes===cleared&&pushes===(task==='push'?1:0)+(nudge!=null?1:0),'Force trace mismatch');
        ensure(dbscan===(['letters','push'].includes(task)?1:0),'Wrong clustering trace');
        ensure(sim.final&&runner.event.line===K.score,'No local check');
        return {result:sim.final,operations,transient:[{home,n,p},views,calls,ctrl],
          trace:{lines:[...lines].sort((a,b)=>a-b),paths:[...paths],spans:[...spans],waits:[...waits]}};
      }finally{sim.destroy()}
    };
    return {mj:mj.mj_versionString(),bytes:new TextEncoder().encode(py.raw).length,digest};
  });
  assert.deepEqual(info,{mj:'4.2.0',bytes:999,digest:native.program_sha256});
  const jobs=native.runs.filter(r=>!process.env.QUICK||!r.seed);
  const probes=[{task:'letters',seed:0,nudge:57}];
  const runs=[],meta={},extra=[],inputs=[];
  let operations=0,verdicts=0,reasons=0;
  for(const row of [...jobs,...probes]){
    const {task,seed,nudge}=row;
    const {result,transient,operations:ops,trace}=await page.evaluate(o=>window.roll(o),{task,seed,nudge});
    const primary=nudge==null;
    console.log(task,seed,'Chrome',result.reason,'native',row.reason||'extra',result.ticks,ops);
    if(primary){
      verdicts+=Number(row.passed===result.passed);
      reasons+=Number(row.reason===result.reason);
      assert.equal(row.ticks,result.ticks);
      assert.equal(row.callbacks,result.callbacks);
      if(!seed)meta[task]=trace;
      operations+=ops;
      runs.push({...result,operations:ops});
    }else{
      assert.equal(result.reason,'grip','Late nudge should spoil the grasp');
      assert.equal(result.manual,true);
      assert.ok(result.shifts[0]>.004);
      extra.push({...result,nudge,operations:ops});
    }
    inputs.push(JSON.stringify(transient));
  }
  const compare=fileURLToPath(new URL('cheng-native.py',import.meta.url));
  const check=spawnSync(process.env.PYTHON||'python3',[compare,program,'--check-calls'],
    {encoding:'utf8',maxBuffer:3e7,input:inputs.join('\n')+'\n'});
  if(check.status!==0)throw Error(check.stderr);
  let decisions=0,callbacks=0,max_command_error=0,max_callback_error=0;
  const observations=check.stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(observations.length,inputs.length);
  for(const [i,row] of [...runs,...extra].entries()){
    const o=observations[i];
    assert.equal(o.commands,row.ticks);
    assert.equal(o.callbacks,row.callbacks.split(' ').length);
    Object.assign(row,{max_callback_error:o.max_callback_error,max_command_error:o.max_command_error});
    assert.ok(o.max_command_error<1e-11&&o.max_callback_error<1e-9,'Different program response '+JSON.stringify(o));
    if(i<runs.length){
      decisions+=o.commands;callbacks+=o.callbacks;
      max_command_error=Math.max(max_command_error,o.max_command_error);
      max_callback_error=Math.max(max_callback_error,o.max_callback_error);
    }
  }
  assert.equal(verdicts,jobs.length);
  assert.equal(reasons,jobs.length);
  const summary={fixture:native.fixture,program_sha256:info.digest,chrome:browser.version(),mujoco:info.mj,
    decisions,callbacks,operations,max_callback_error,max_command_error,verdicts,reasons,meta,runs,extra};
  console.log({decisions,callbacks,operations,max_callback_error,max_command_error,verdicts,reasons});
  writeFileSync(out,JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
