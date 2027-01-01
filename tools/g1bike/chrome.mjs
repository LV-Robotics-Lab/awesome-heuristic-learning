// Run the same browser engine and the same Python tracing as the gallery.
// No reference answer, numeric baseline, or saved actuator sequence enters a ride.
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4295/',out='bike-browser.jsonl',...runs]=process.argv.slice(2);
const path=new URL('lab/g1bike/',base);
assert(['127.0.0.1','localhost'].includes(path.hostname));
const seen=existsSync(out)?readFileSync(out,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s)):[];
const browser=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-timer-throttling']});
const chrome=browser.version();
try{
  const list=async()=>{
    const page=await browser.newPage();
    const response=await page.goto(new URL('config.json',path).href);
    const data=await response.json();
    await page.close();
    return [Object.keys(data.riders),Object.keys(data.tests)];
  };
  const [names,tests]=await list();
  for(const run of runs.length?runs:names){
    assert(names.includes(run));
    const subset=tests.filter(test=>!seen.find(r=>r.run===run&&r.test===test));
    if(!subset.length)continue;
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    await page.goto(new URL('config.json',path).href);
    await page.evaluate(async()=>{
      const engine=await import('./engine.js');
      globalThis.core=await engine.boot();
      globalThis.digest=engine.sha;
    });
    for(const test of subset){
      const result=await page.evaluate(async([run,test])=>{
        const e=globalThis.core,initial=await e.reset(run,test,true);
        const nq=e.world.m.nq;
        const q=new Float64Array(801*nq);
        let a,steps=0,flags=0,coasts=0,calls=0,lines=0,shove=0,first=null;
        const gates=[],moves=[],posts=[];
        const rider=e.sources()['controller.py'].split('\n');
        do{
          a=e.tick();
          q.set(e.world.d.qpos,steps*nq);steps++;
          if(a.cycle!==steps||a.before.time!==initial.time+(steps-1)/20||a.time!==steps/20||
              !a.trace.calls.length||!a.trace.lines.length||a.targets.length!==29||
              a.physics.steps!==50||a.physics.ms!==1||
              a.trace.lines.some(x=>!rider[x[0]-1])||!a.trace.calls.some(x=>x[0]==='control'&&x[5]==='control')||
              !a.trace.calls.some(x=>x[0]==='verdict'&&x[5]==='_check_outcome')||
              !a.trace.calls.some(x=>x[0]==='observe'&&x[5]==='observe')||Math.abs(a.physics.time-a.time)>1e-8)
            throw Error('Invalid cycle '+steps+' in '+run+' '+test);
          if(!first)first=Array.from(e.world.d.ctrl);
          if(a.gates>gates.length)gates.push(steps);
          for(const m of a.physics.moves)moves.push(m);
          if(a.physics.touching.length&&!posts.length)posts.push([steps,...a.physics.touching]);
          if(a.outcome.hit_post)flags++;
          if(a.physics.torque===0)coasts++;
          shove+=a.physics.pushed;
          lines+=a.trace.lines.length;
          for(const x of a.trace.calls)calls+=x[7];
        }while(!a.outcome.done&&steps<801);
        if(!a.outcome.done)throw Error('Timeout');
        const {reached,off_bike,hit_post,timed_out}=a.outcome;
        return {run,test,passed:reached,steps,off_bike,timed_out,gates,hit:hit_post,posts,flags,
          changes:moves.length,firstChange:moves.at(0),shove,coasts,calls,lines,
          qpos:await globalThis.digest(q.subarray(0,nq*steps)),first};
      },[run,test]);
      appendFileSync(out,JSON.stringify({...result,chrome})+'\n');
      console.log(run,test,result.passed,result.steps,seen.push(result));
    }
    await page.close();
  }
}finally{await browser.close()}
