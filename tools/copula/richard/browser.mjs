// Run the gallery's real Python callbacks and MuJoCo 4.2 engine in Chrome.
// The browser receives only settings. Numeric probes stay in the Node process.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const [site,input,output,limit]=process.argv.slice(2),source=process.env.CONTROL_SOURCE;
const checker=fileURLToPath(new URL('./actions.py',import.meta.url));
const base=new URL(site);
assert(['localhost','127.0.0.1'].includes(base.hostname)&&output);
const ref=JSON.parse(readFileSync(input));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-gpu','--disable-software-rasterizer',
  '--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking','--disable-extensions','--disable-sync']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('pageerror',e=>console.error(e.message));
  page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url())});
  const url=new URL('richard-test.html',base).href;
  await page.route('**/*',route=>{
    const target=route.request().url();
    if(target===url)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>PiPER test</title>'});
    return new URL(target).origin===base.origin?route.continue():route.abort();
  });
  await page.goto(url);
  const runtime=await page.evaluate(async()=>{
    const [{default:init},{verified},lib,{Runner}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),
      import('./lab/copula/richard/index.js'),import('./lab/runner.js')]);
    const binary=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(binary.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const mj=await init({wasmBinary}),py=await lib.controller(),en=(en,cn)=>en;
    globalThis.trial=async(options)=>{
      const scene=await lib.workcell(options);
      const sim=lib.simulation(mj,en,scene,py,null),runner=new Runner(sim),K=sim.richardKeys,d=sim.data;
      const n=scene.goals.length;
      const packets=options.capture?new Float64Array((d.qpos.length+d.qvel.length+12*n+14)*19400):null;
      let endAt=0;
      const raw=sim.raw.split('\n'),calls=new Set(),events=[],probes=[],lines={},forces=[];
      let count=0,ticks=0,returns=0,changes=0;
      const pos=d.qpos.slice(),ctrl=d.ctrl.slice();
      const same=(a,b,line)=>{
        for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error('Unexpected mutation at '+sim.lines[line]);
      };
      try{
        while(!runner.done){
          if(!runner.next())continue;
          count++;
          const line=runner.event.line;
          const reading=sim.detail(),at=reading.richardLine;
          if(at){
            if(!raw[at-1]?.trim()||raw[at-1].trim().startsWith('#')||line!==K[at])
              throw Error('No execution at L'+at);
            lines[at]=(lines[at]||0)+1;
            if(at===171||at===150)returns++;
          }
          for(const call of runner.ops.at(-1).calls||[])calls.add(call.path);
          if(line===K.write){
            changes++;
            ctrl.set(d.ctrl);
            if(packets)for(const field of [d.qpos,d.qvel,d.xpos.subarray(57,57+3*n),d.xmat.subarray(171,171+9*n),d.ctrl]){
              packets.set(field,endAt);endAt+=field.length;
            }
            const prev=events.at(-1);
            const changed=!prev||prev[1]!==reading.phase||prev[2]!==reading.item;
            if(changed)events.push([ticks,reading.phase,reading.item]);
            if(changed||ticks%250===0)probes.push([ticks,Array.from(d.ctrl),Array.from(d.qpos)]);
            if(reading.push)forces.push(ticks);
          }else same(ctrl,d.ctrl,line);
          if(line===K.physics){
            ticks++;
            pos.set(d.qpos);
          }else same(pos,d.qpos,line);
          if(reading.piperStep!==ticks||Math.abs(d.time-ticks*.002)>1e-8)throw Error('Clock mismatch');
          if(reading.score&&line!==K.judge)throw Error('Premature verdict');
        }
        const end=sim.detail(),r=end.score;
        if(returns!==ticks||changes!==ticks||!r||r.seed!==options.seed)throw Error('Incomplete run');
        if(options.task==='disturb'&&(forces.length!==55||forces[0]!==r.push_step))throw Error('Push mismatch');
        if(packets)globalThis.obs=new Uint8Array(packets.buffer,0,endAt*8);
        return {ticks,count,result:{...r,moves:end.maneuvers},events,probes,calls:[...calls],lines};
      }finally{sim.destroy()}
    };
    return {...py.versions,mujoco:mj.mj_versionString()};
  });
  const rows=[],coverage={},entry=new Set();
  const targets=ref.trials.slice(0,limit?Number(limit):ref.trials.length);
  const {trials,...meta}=ref;
  for(const native of targets){
    const {seed,revision,mode,task}=native;
    assert.equal(typeof seed,'string');
    const key={seed,revision,mode,task};
    const start=Date.now();
    const web=await page.evaluate(p=>globalThis.trial(p),{seed,revision,task,capture:!!source,
      force:mode.startsWith('double')?2:0,flip:mode==='double_reverse',shifted:mode==='shift5'});
    let controls;
    if(source){
      // Send the observed states to native Python in order. Keep comparisons
      // with this identical input separate from the independent simulations.
      const chunks=[Buffer.from(JSON.stringify({...key,ticks:web.ticks,events:web.events})+'\n')];
      const size=await page.evaluate(()=>globalThis.obs.byteLength);
      const step=1024*768;
      for(let i=0;i<size;i+=step){
        const raw=await page.evaluate(([i,n])=>globalThis.obs.subarray(i,i+n).toBase64(),[i,step]);
        chunks.push(Buffer.from(raw,'base64'));
      }
      await page.evaluate(()=>delete globalThis.obs);
      controls=await new Promise((resolve,reject)=>{
        const child=spawn(process.env.PYTHON||'python3',['-I','-B',checker,source]);
        const log=[],errors=[];
        child.on('error',reject);
        child.stdout.on('data',s=>log.push(s));
        child.stderr.on('data',s=>errors.push(s));
        child.stdin.on('error',e=>errors.push(Buffer.from(e.message)));
        child.on('close',status=>{
          if(status!==0)return reject(Error(String(Buffer.concat(errors))));
          try{resolve(JSON.parse(Buffer.concat(log)))}catch(e){reject(e)}
        });
        child.stdin.end(Buffer.concat(chunks));
      });
      assert.equal(controls.commands,web.ticks);
      console.log('Same input',controls.commands,controls.exact,controls.maxAbs,controls.matchedChanges);
    }
    const expected=native.result;
    for(const name of web.calls)entry.add(name);
    const hit=coverage[revision]??={};
    for(const [line,n] of Object.entries(web.lines))hit[line]=(hit[line]||0)+n;
    const byTick=new Map(native.probes.map(a=>[a[0],a]));
    let samples=0,maxTarget=0,maxPosition=0;
    for(const [tick,ctrl,q] of web.probes){
      const original=byTick.get(tick);
      if(!original)continue;
      samples++;
      for(let i=0;i<ctrl.length;i++)maxTarget=Math.max(maxTarget,Math.abs(original[1][i]-ctrl[i]));
      for(let i=0;i<q.length;i++)maxPosition=Math.max(maxPosition,Math.abs(original[2][i]-q[i]));
    }
    const sameEvents=JSON.stringify(web.events)===JSON.stringify(native.events);
    const data=r=>Object.fromEntries(['passed','seconds','reason','push_mm','push_step','push_index','push_target',
      'moves','max_error_mm','min_grip_steps','dual_steps'].filter(k=>k in r).map(k=>[k,r[k]]));
    const p=data(expected),q=data(web.result);
    const delta=Object.keys(p).filter(k=>JSON.stringify(p[k])!==JSON.stringify(q[k]));
    rows.push({...key,published:native.published,native:p,chrome:q,ticks:web.ticks,stops:web.count,
      controls,differentFields:delta,identicalPhases:sameEvents,samples,maxTarget,maxPosition});
    console.log(rows.length,task,mode,seed,revision,q.passed,q.seconds,delta,'phases',sameEvents,'ms',Date.now()-start);
  }
  const agree=(a,b,k)=>rows.filter(row=>row[a][k]===row[b][k]).length;
  const matched={
    verdicts:agree('native','chrome','passed'),seconds:agree('native','chrome','seconds'),
    publishedVerdicts:agree('published','chrome','passed'),
    publishedTime:agree('published','chrome','seconds'),
    phases:rows.filter(r=>r.identicalPhases).length
  };
  if(source){
    matched.sameInput={
      commands:rows.reduce((n,r)=>n+r.controls.commands,0),
      exact:rows.reduce((n,r)=>n+r.controls.exact,0),
      maxAbs:Math.max(...rows.map(r=>r.controls.maxAbs)),
      phases:rows.filter(r=>r.controls.matchedChanges).length
    };
  }
  const result={...meta,browser:{chrome:browser.version(),...runtime},cases:rows.length,matched,coverage,calls:[...entry],rows};
  writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(matched);
}finally{await browser.close()}
