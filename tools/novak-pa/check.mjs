// Usage: node check.mjs /tmp/pa/native /tmp/pa/browser [--physics] [--trace] [seeds...]
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {local} from '../dyno/local.mjs';

const [from,to,...args]=process.argv.slice(2);
const test=await local([resolve(from)]);
const {page}=test,dir=resolve(to),mechanical=args.includes('--physics'),trace=args.includes('--trace');
mkdirSync(dir,{recursive:true});
const seeds=args.filter(s=>!s.startsWith('--')).map(Number);
if(!seeds.length)for(let i=100;i<120;i++)seeds.push(i);
try{
  if(mechanical){
    await page.evaluate(async()=>{
      const m=await import('/lab/novakfoam/pa/models.js');
      window.sim=await m.physics(new AbortController().signal);
    });
  }else{
    const info=await page.evaluate(async()=>{
      const m=await import('/lab/novakfoam/pa/engine.js');
      window.adapter=await m.init(new AbortController().signal);
      return adapter.info;
    });
    writeFileSync(join(dir,'runtime.json'),JSON.stringify({...info,chrome:test.version}));
    console.log(info);
  }
  for(const seed of seeds){
    if(mechanical){
      // Drive the model with the exact native commands. Only this diagnostic
      // reads reference angles. Normal browser runs compute every action.
      const result=await page.evaluate(async seed=>{
        await sim.prepare(seed);
        const body=await fetch('/private/'+seed+'.f64').then(r=>r.arrayBuffer());
        const states=new Float64Array(body);
        if(!states.length||states.length%155)throw Error('Native record dimensions');
        const diagnostic={calls:0,frames:0,drift:0,load:0,first:null,maxInitial:0,firstDrift:null};
        function diff(a,b){
          let max=0;
          for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));
          if(!Number.isFinite(max))throw Error('Nonfinite deviation');
          return max;
        }
        for(let i=0;i<states.length;i+=155){
          const r=states.subarray(i,i+155),d=sim.sim.data;
          sim.advance(r.subarray(1,7),r[0],r.subarray(7,9));
          const delta=Math.max(diff(d.qpos,r.subarray(9)),diff(d.xpos,r.subarray(29)),diff(d.xmat,r.subarray(59)));
          const force=diff(d.force,r.subarray(149));
          diagnostic.calls++;
          diagnostic.frames+=r[0];
          if(!i){
            diagnostic.first=[[...d.force],[...r.subarray(149)]];
            if(force>1e-6)throw Error('Inconsistent actuator feedback '+JSON.stringify(diagnostic));
          }
          if(diagnostic.calls<=8)diagnostic.maxInitial=Math.max(diagnostic.maxInitial,delta,force);
          diagnostic.drift=Math.max(diagnostic.drift,delta);
          diagnostic.load=Math.max(diagnostic.load,force);
          if(!diagnostic.firstDrift&&Math.max(delta,force)>1e-6)diagnostic.firstDrift=diagnostic.calls;
        }
        return diagnostic;
      },seed);
      console.log('physics',seed,result.calls,result.drift,result.load,result.firstDrift);
      writeFileSync(join(dir,seed+'.physics.json'),JSON.stringify(result));
      continue;
    }
    const run=await page.evaluate(seed=>adapter.simulate(seed),seed);
    const {result}=run;
    assert.equal(result.seed,seed);
    assert.equal(result.trace.length,result.moves);
    assert.equal(run.steps,Math.round(result.sim_s*500));
    console.log('policy',seed,result.pass,result.moves,result.sim_s,run.steps,run.samples);
    writeFileSync(join(dir,seed+'.json'),JSON.stringify(run));
    if(trace){
      const check=await page.evaluate(async seed=>{
        const events={},owners=new Set(),paths=new Set();
        let steps=0,count=0,prior=0,answer;
        const it=await adapter.run({seed},true);
        try{
          for(;;){
            const {value:e,done}=await it.next();
            if(done||e.idx!==count++||!e.file||!e.owner)throw Error('Missing event or active frame');
            events[e.kind]=(events[e.kind]||0)+1;
            owners.add(e.owner);
            for(const item of e.calls)paths.add(item.path);
            if(e.substeps){
              if(e.pose?.q?.length!==20||e.pose.pos.length!==30||e.pose.rot.length!==90)throw Error('Invalid transform dimensions');
              steps+=e.substeps;
            }
            if(e.time<prior||Math.abs(steps*.002-e.time)>1e-6)throw Error('Physics clock differs from trace');
            prior=e.time;
            if(e.last){answer=e.result;break}
          }
        }finally{it.return?.()}
        return {steps,events,answer,owners:[...owners],paths:[...paths]};
      },seed);
      assert.deepEqual(check.answer,result);
      assert.equal(check.steps,run.steps);
      const e=check.events;
      assert.equal(e.motion,e.command);
      assert.equal(e.visual,1);
      assert.equal(e.truth,1);
      assert.equal(e.rest,16);
      assert.equal(e.verify,1);
      assert.equal(e.done,1);
      assert.equal(e.update,result.moves);
      assert.equal(e.fault||0,result.kind==='slip'?1:0);
      assert.equal(e.restore||0,result.trace.filter(t=>!t.held&&['grip_close','unload','test_lift','lift'].includes(t.contact.at(-1)[0])).length);
      assert.equal(e.exposure,result.moves+6);
      assert.ok(check.owners.length>5&&check.paths.some(p=>p.includes('Session.next_move')));
      delete check.answer;
      console.log('trace',seed,e.motion,check.paths.length);
      writeFileSync(join(dir,seed+'.trace.json'),JSON.stringify(check));
    }
  }
  assert.deepEqual(test.errors,[]);
}finally{await test.close()}
