// Run the live policy AND solver. Use no archived commands, poses or scores.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,work]=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(site)||!work)
  throw Error('node browser.mjs http://127.0.0.1:8000/ /path/to/work');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome'});
const versions=await browser.version();
const out={chrome:versions};
try{
  for(const wave of ['479','201']){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(site+'lab/sharpa/479.py.txt');
    const info=await page.evaluate(async wave=>{
      const {load}=await import('/lab/sharpa/index.js');
      const {Runner}=await import('/lab/runner.js');
      const frames=[],actions=[],counts={},steps=[];
      const task=await load({zh:false,options:{wave},signal:new AbortController().signal,
        observe(s,command){
          if(command){actions.push(...s.command);return}
          frames.push(...s.qpos,...s.qvel,...s.ctrl,...s.qfrc_applied,...s.wrist_pose,...s.wrist_twist,
            ...s.metrics,s.contacts.length/12,...s.contacts);
        }});
      const runner=new Runner(task);
      let visits=0,first=null,last=null;
      while(!runner.done){
        runner.step();
        const now=task.detail().waveInfo;
        if(runner.done)break;
        const trace=runner.ops.at(-1);
        if(!trace)throw Error('step without trace');
        visits++;
        if(!first)first=trace;
        last=trace;
        for(const {path,n} of trace.calls||[])counts[path]=(counts[path]||0)+n;
        if(trace.line===task.lines.length-2){
          if(!now.fresh)throw Error('out-of-date contact sample');
          steps.push(now.steps);
        }
        if(visits>180000)throw Error('unexpected timeout');
      }
      if(!steps.every((m,i)=>m===i+1))throw Error('missing measurement');
      function encode(array){
        const bytes=new Uint8Array(Float64Array.from(array).buffer);
        const chunks=[];
        for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
        return chunks.join('');
      }
      const end=task.detail().waveInfo;
      const result={frames:encode(frames),actions:encode(actions),commands:actions.length/28,
        visits,first,last,counts,steps:steps.length,missing:end.missing,solver:task.visual.fast?'fused':'scalar'};
      // Try the public checkpoint on a fresh run through the same interpreter.
      runner.reset();
      while(!runner.done&&!task.checkpoint())runner.step();
      const point=task.detail().waveInfo;
      result.checkpoint={ms:point.steps,table:point.table,contacts:point.contacts.length,
        lift_mm:1000*point.h,force:point.fz};
      while(!runner.done&&task.detail().waveInfo.steps===point.steps)runner.step();
      result.nextContacts=task.detail().waveInfo.contacts.length;
      return result;
    },wave);
    const {frames,actions,...report}=info;
    const old=wave==='201';
    console.log(wave,report.commands,report.steps,report.checkpoint,report.nextContacts);
    assert.equal(report.steps,old?1115:1080);
    assert.equal(report.missing,old?1:0);
    assert.equal(report.checkpoint.ms,old?685:624);
    assert.equal(report.checkpoint.table,false);
    assert.equal(report.checkpoint.contacts===0,old);
    assert.ok(report.nextContacts>0);
    assert.equal(report.counts['tick › Lift.step › mj_step'],report.steps);
    assert.equal(report.counts['tick › Policy.act › smooth'],2*report.commands);
    assert.equal(report.counts['tick › Policy.act › pulse']||0,old?report.commands:0);
    assert.deepEqual(errors,[]);
    out[wave]=report;
    for(const [name,b64] of [['bin',frames],['actions',actions]])
      writeFileSync(work+'/'+wave+'/chrome.'+name,Buffer.from(b64,'base64'));
    await page.close();
  }
  writeFileSync(work+'/traces.json',JSON.stringify(out,null,2)+'\n');
}finally{await browser.close()}
