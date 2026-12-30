// The browser loads no native data. Exercise the published Python and its
// resumable twin at the current state, then hash all 32 fields of every step.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const [directory,limit='80']=process.argv.slice(2);
if(!directory)throw Error('browser.mjs private-output [seed-count]');
const base=new URL('lab/',process.env.SITE||'http://127.0.0.1:4348/').href;
const target=path.resolve(directory);
fs.mkdirSync(target,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1']});
const log=path.join(target,'episodes.jsonl');
fs.writeFileSync(log,'');
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}));
  await page.goto(new URL('koriwalker/policy.py.txt',base).href);
  const {panels,versions}=await page.evaluate(async base=>{
    const [{Runner},{open}]=await Promise.all([import(base+'runner.js'),import(base+'koriwalker/engine.js')]);
    const walker=await open(new AbortController().signal,true);
    globalThis.run=async(seed,policy,debug)=>{
      const env=walker.reset(seed,policy),script=walker.script(policy);
      const runner=new Runner({...script,dt:.02,tick:()=>walker.tick(env,script.emit)});
      const data=new Float64Array(1601*32);
      const events=new Set(),used=new Set();
      data.set(env.state,0);
      data[29]=env.pose[0];
      let operations=0;
      while(!runner.done){
        const prev=env.steps,pose=env.pose;
        while(runner.next()){
          operations++;
          const event=runner.ops.at(-1);
          used.add(event.line);
          if(event.line===script.lines.length-1){
            if(env.steps!==prev+1||env.pose===pose||env.pending)throw Error('Stale physics line');
            const n=k=>event.calls?.find(x=>x.path.endsWith(k))?.n;
            if(n('kernel.motor')!==4||n('kernel.advance')!==1||n('kernel.ray')!==10)
              throw Error('Missing physics calls '+JSON.stringify(event));
          }else if(env.steps!==prev||env.pose!==pose)throw Error('Physics moved while the controller was suspended');
          if(event.line>=2&&event.line<script.lines.length-2&&!event.owner.endsWith('.step_heuristic'))
            throw Error('Wrong owner '+JSON.stringify(event));
          if(event.line===script.lines.length-2&&env.pending?.length!==4)throw Error('Missing pending command');
          for(const call of event.calls??[])events.add(call.path);
        }
        if(env.steps!==prev+1||env.steps>1600||runner.count!==env.steps)throw Error('Step counter mismatch');
        const i=env.steps*32;
        data.set(env.state,i);data.set(env.action,i+24);
        data.set([env.reward,env.pose[0],env.score,env.effort],i+28);
      }
      if(script.inactive.some(i=>used.has(i)))throw Error('Unreleased braking path ran');
      const bytes=new Uint8Array(data.buffer,0,(env.steps+1)*32*8);
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      const digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
      let trace;
      if(debug){
        let s='';
        for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
        trace=btoa(s);
      }
      return {seed,policy,steps:env.steps,return:env.score,dx:env.pose[0]-env.x0,effort:env.effort,
        finish:env.outcome==='finish',fall:env.outcome==='fell',digest,operations,
        calls:[...events],executed:[...used],lines:script.lines.length,inactive:script.inactive,trace};
    };
    globalThis.done=()=>walker.dispose();
    return {panels:walker.panels,versions:walker.versions};
  },base);
  console.log('Chromium',browser.version(),versions);
  let count=0;
  for(const [panel,rows] of Object.entries(panels)){
    for(const [seed] of rows){
      if(count>=Number(limit))break;
      count++;
      for(const policy of ['feedback','nofoot','gym']){
        const {trace,...record}=await page.evaluate(args=>run(...args),[seed,policy,!!process.env.WALKER_BINARY]);
        if(trace)fs.writeFileSync(path.join(target,seed+'-'+policy+'.f64'),Buffer.from(trace,'base64'));
        fs.appendFileSync(log,JSON.stringify({panel,...record})+'\n');
        console.log(count,panel,seed,policy,record.steps,record.return,record.digest.slice(0,12));
      }
    }
  }
  if(errors.length)throw Error(errors.join('\n'));
  await page.evaluate(()=>done());
}finally{await browser.close()}
