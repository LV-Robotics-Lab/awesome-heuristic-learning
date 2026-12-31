// Local Chrome test. The optional reference arrays live only in this test
// harness. The application never requests samples or reads the test report.
import {launch,base,arg} from './tools.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {moves,trials} from '../../docs/lab/cyberdex/options.js';
import pin from '../../docs/lab/cyberdex/pin.js';

const native=JSON.parse(readFileSync(arg('--native')||new URL('./native.json',import.meta.url)));
assert.equal(native.revision,pin.ref);
const samples=arg('--samples'),quick=process.argv.includes('--quick');
const browser=await launch(),page=await browser.newPage();
const report={revision:pin.ref,native:native.system,chrome:browser.version(),summaries:{},cases:[]};
const url=path=>new URL(path,base).href;
try{
  await page.route(url('cyberdex-test.html'),r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>CyberDex</title>'}));
  if(samples)for(const move of moves){
    await page.route(url(move+'-local.bin'),r=>r.fulfill({contentType:'application/octet-stream',path:join(samples,move+'.bin')}));
  }
  await page.goto(url('cyberdex-test.html'));
  report.engine=await page.evaluate(async()=>{
    const {default:init}=await import('./lab/vendor/mj42/init.js');
    const z=await fetch('./lab/vendor/mj42/mujoco.bin');
    const bytes=await new Response(z.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary:bytes});
    const {load}=await import('./lab/cyberdex/index.js');
    const {Runner}=await import('./lab/runner.js');
    window.simulate=async(move,trial,check)=>{
      const opts={move,trial};
      const task=await load({mj,options:opts,signal:new AbortController().signal});
      const {model:m,data:d}=task;
      try{
        const start=task.detail().cyber;
        if(start.info.move!==move||start.info.trial!==trial||task.dt!==.002)throw Error('Unexpected trial');
        const runner=new Runner(task);
        const source=task.raw.split('\n');
        const stats={commands:0,targets:0,changed:0,maxCtrlRad:0,maxJointRad:0,
          maxCentreMM:0,maxTurns:0,maxLeanDeg:0,firstJointGap:null};
        const piece=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,'piece');
        const ref=check?new Float64Array(await (await fetch('./'+move+'-local.bin')).arrayBuffer()):null;
        const stride=21+m.nq+5;
        if(ref&&ref.length!==10000*stride)throw Error('Wrong sample count');
        let ops=[],prevTime=0;
        while(!runner.done){
          runner.step();
          const {line,python}=runner.event;
          if(runner.done)break;
          if(check&&stats.commands<3){
            const state=task.detail().cyber;
            if(state.python!==python||!source[python-1]?.trim())throw Error('Original source mismatch');
            if(d.time!==prevTime&&line!==5)throw Error('Advanced at non-step line');
            if(line===3&&!state.target||line===4&&state.target)throw Error('Unissued target');
            const op=runner.ops.at(-1);
            ops.push({line,python,owner:op.owner,calls:op.calls?.map(c=>c.path)});
            prevTime=d.time;
          }
          if(line===4){
            if(ref){
              const start=stats.commands*stride;
              const ctrl=d.ctrl;
              for(let j=0;j<21;j++){
                const delta=Math.abs(ctrl[j]-ref[start+j]);
                stats.maxCtrlRad=Math.max(stats.maxCtrlRad,delta);
                stats.changed+=+(delta!==0);
              }
            }
            stats.commands++;stats.targets+=21;
          }
          if(check&&line===8){
            const cd=task.detail().cyber,q=d.qpos,p=d.xpos;
            if(cd.assessed!==stats.commands||cd.measured!==stats.commands||cd.step!==stats.commands)
              throw Error('Inconsistent clock');
            const k=(stats.commands-1)*stride+21;
            for(let j=7;j<28;j++){
              const delta=Math.abs(q[j]-ref[k+j]);
              stats.maxJointRad=Math.max(stats.maxJointRad,delta);
              if(!stats.firstJointGap&&delta>1e-4)stats.firstJointGap=stats.commands;
            }
            const at=k+m.nq;
            stats.maxCentreMM=Math.max(stats.maxCentreMM,1000*Math.hypot(...[0,1,2].map(j=>p[3*piece+j]-ref[at+j])));
            stats.maxTurns=Math.max(stats.maxTurns,Math.abs(cd.turns-ref[at+3]));
            stats.maxLeanDeg=Math.max(stats.maxLeanDeg,Math.abs(cd.lean-ref[at+4]));
          }
        }
        const end=task.detail().cyber;
        if(end.step!==stats.commands||end.step!==Math.round(end.result.seconds/task.dt))throw Error('Step mismatch');
        if(!end.result||end.passed===null)throw Error('Missing terminal assessment');
        if(check&&stats.commands!==10000)throw Error('Incomplete nominal');
        return {move,trial,offset:start.info.offset,entry:start.info.entry,
          steps:end.step,passed:end.passed,works:end.works,result:end.result,
          samples:check?stats:undefined,ops:check?ops:undefined};
      }finally{task.close()}
    };
    return mj.mj_versionString();
  });
  assert.equal(report.engine,'4.2.0');
  for(const move of moves){
    const ref=native.cases[move];
    const summary=report.summaries[move]={checked:0,matched:0,entryChecked:0,entryPassed:0,entryMatched:0};
    for(const item of trials(move)){
      const {key,group,cond,draw,entry}=item;
      if(quick&&key!=='rest')continue;
      const nominal=key==='rest';
      const a=nominal?ref.nominal:draw?ref.offsets[draw]:ref[group][cond];
      const ok=nominal?ref.entry['from rest']:a.works;
      const b=await page.evaluate(args=>window.simulate(...args),[move,key,!!samples&&nominal]);
      const r=b.result;
      if(draw)assert.deepEqual(b.offset,a.offset);
      assert.equal(b.entry,!!entry);
      if(b.samples){
        assert.equal(b.samples.changed,0);
        assert.equal(b.samples.targets,210000);
        assert.ok(b.ops.some(o=>o.owner==='tick › rollout › command'&&o.calls?.some(c=>c.endsWith(' › sin'))));
        assert.ok(b.ops.some(o=>o.owner==='tick › rollout'&&o.calls?.some(c=>c.endsWith(' › mj_step'))));
        if(!report.firstCycle)report.firstCycle=b.ops.slice(0,9);
        delete b.ops;
      }
      if(!Object.values(r).every(x=>x==null||Number.isFinite(x)))throw Error('Nonfinite measurements');
      b.nativePassed=ok;
      b.delta={turns:r.turns-a.turns,lean_deg:r.lean_deg-a.lean_deg,no_contact:r.no_contact-a.no_contact};
      b.nativeLost=a.lost_at_s;
      summary.checked++;summary.matched+=+(b.passed===ok);
      if(entry){summary.entryChecked++;summary.entryPassed+=+b.passed;summary.entryMatched+=+(b.passed===ok)}
      report.cases.push(b);
      if(arg('--out'))writeFileSync(arg('--out'),JSON.stringify(report,null,2)+'\n');
      console.log(move,key,b.steps,r.turns.toFixed(4),'native',a.turns.toFixed(4),
        b.passed?'pass':'fail',b.passed===ok?'agree':'DIFFERENT');
    }
    assert.equal(summary.checked,quick?1:move==='knob'?25:33);
  }
  console.log(report.summaries);
}finally{await browser.close()}
