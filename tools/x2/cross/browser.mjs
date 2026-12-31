// Run with NODE_PATH pointing to Playwright. Serve docs/ on loopback.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const [out,base='http://127.0.0.1:4292/',single='',levels='10',modes='official,official_delay,hardware',first='012']=process.argv.slice(2);
if(!out)throw Error('node browser.mjs OUT [site] [robot] [levels] [conditions] [seeds]');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-gpu','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  for(const robot of (single?[single]:['unitree_g1','unitree_h1','t2','x2_ultra','booster_t1_29dof','engineai_pm01'])){
    for(const level of Array.from(levels,Number)){
      const dir=join(out,robot,'browser');
      mkdirSync(dir,{recursive:true});
      const page=await browser.newPage();
      await page.goto(new URL('lab/x2/cross/kernel.js',base).href);
      const python=await page.evaluate(async({robot,level})=>{
        const {session}=await import('./runtime.js');
        window.run=await session(new AbortController().signal,robot,level,true);
        return run.versions;
      },{robot,level});
      for(const mode of modes.split(','))for(const seed of Array.from(first,Number)){
        const {row,file}=await page.evaluate(({robot,mode,seed})=>{
          const r=window.run;
          let ev=r.restart(robot,seed,mode,false);
          const calls={},keys={},states=[];
          let n=0,steps=0,pending=0;
          const must=(yes,reason)=>{if(!yes)throw Error([robot,mode,seed,ev.key,ev.k,reason].join(' '))};
          while(true){
            must(++n<80000,'non-terminating');
            keys[ev.key]=(keys[ev.key]||0)+1;
            for(const [name,count] of ev.calls)calls[name]=(calls[name]||0)+count;
            must(ev.owner.startsWith('evaluate.episode'),'missing frame');
            if(ev.key==='E190'){
              must(ev.args[0]===++pending&&ev.calls.some(([s,c])=>s==='evaluate.episode › mujoco.mj_step'&&c===1),'step');
              must(Math.abs(ev.args[1]-(steps*4+pending)*.005)<1e-9,'time');
            }
            if(ev.key==='E218'){
              must(pending===4&&ev.k===steps,'sample');
              const {q,v,ctrl,torque,time}=r.snapshot();
              must(q.every((x,i)=>x===r.data.qpos[i])&&time===r.data.time,'pose');
              states.push(...q,...v,...ctrl,...torque);
              steps++;pending=0;
            }
            if(ev.key==='E227')break;
            ev=r.next();
          }
          const stats=ev.args[0];
          must(states.every(Number.isFinite)&&stats.steps===steps,'log');
          must(keys.E165===steps&&keys.C256===steps&&keys.E214===steps,'count');
          must(calls['evaluate.episode › Controller.act › Planner.act › plan.run']===keys.C311,'plan calls');
          must(calls['evaluate.episode › Controller.act › estimator.f']===steps,'state estimates');
          const bytes=new Uint8Array(new Float64Array(states).buffer);
          let body='';
          for(let k=0;k<bytes.length;k+=16384)body+=String.fromCharCode(...bytes.subarray(k,k+16384));
          return {row:{...stats,keys,n},file:btoa(body)};
        },{robot,mode,seed});
        const key=[level,mode,seed].join('-');
        Object.assign(row,{robot,level,python,browser:browser.version()});
        writeFileSync(join(dir,key+'.f64.gz'),gzipSync(Buffer.from(file,'base64')));
        writeFileSync(join(dir,key+'.json'),JSON.stringify(row)+'\n');
        console.log(robot,key,row.steps,row.done,row.errors.body_position_m.toFixed(6),row.n);
      }
      await page.evaluate(()=>run.dispose());
      await page.close();
    }
  }
}finally{await browser.close()}
