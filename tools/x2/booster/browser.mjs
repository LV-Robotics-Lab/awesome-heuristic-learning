// Execute the same modules as worker.js. Optionally save the exact arrays
// used by packets.py outside docs/. No native trace is read by the browser.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const out=process.argv[2];
if(out)mkdirSync(out,{recursive:true});
const channel=process.env.HP_BROWSER||undefined;
const browser=await chromium.launch({channel,args:['--num-raster-threads=1','--renderer-process-limit=1']});
const clips=['booster'];
const modes=(process.env.MODES||'hardware,official,official_delay,clean,mismatch,push').split(',');
const seeds=(process.env.SEEDS||'0,1,2').split(',').map(Number);
const round=process.env.ROUND||'full';
try{
  const page=await browser.newPage();
  for(const rule of clips)for(const trial of modes){
    await page.goto(new URL('lab/x2/kernel.js',base).href);
    const options={rule,trial,round,verify:true};
    await page.evaluate(async options=>{
      const [{Runner},{load}]=await Promise.all([import('../runner.js'),import('./index.js')]);
      const task=await load({options});
      globalThis.x2={task,runner:new Runner(task)};
    },options);
    for(const seed of seeds){
      const {row,encoded}=await page.evaluate(async({seed,options,save})=>{
        const {task,runner}=globalThis.x2;
        const timed=options.round==='wall';
        const check=(value,msg)=>{if(!value)throw Error(msg+' at '+JSON.stringify(task.detail().x2))};
        runner.reset(seed);
        const history=new Float64Array(137*500),counts={},calls={};
        let records=0,physics=0,decisions=0,events=0,previous=task.data.qpos.slice(),guard=false;
        let firstTime=null;
        const start=performance.now();
        while(!runner.done){
          if(!runner.next())continue;
          const op=runner.ops.at(-1),s=task.detail().x2,key=s.key,d=task.data;
          counts[key]=(counts[key]||0)+1;
          const names=(op.calls||[]).map(x=>x.path.split(' › ').at(-1));
          for(const {path,n} of op.calls||[])calls[path]=(calls[path]||0)+n;
          check(++events<40000,'Unexpected iteration count');
          check(op.owner.startsWith('tick › evaluate.episode')&&op.line===runner.event.line,'Suspended stack');
          if(key==='E164')guard=s.active;
          if(key==='E165'){decisions++;check(guard&&names.includes('Stream.packet'),'Missing sensor packet')}
          if(key==='C82')check(guard&&names.includes('estimator.f')&&op.owner.endsWith('Controller.act'),'Estimator');
          if(key==='C82')check(names.includes('estimator.drive')&&op.calls.some(c=>c.path.includes('Controller.act › estimator.drive › estimator.f')),'drive tree');
          if(key==='E190'){
            check(names.includes('mujoco.mj_step')&&task.lines[op.line]==='mujoco.mj_step(model, data)','mj_step');
            physics++;
            check(!d.qpos.subarray(0,38).every((x,i)=>x===previous[i]),'Stale pose');
            if(physics%4)check(d.qpos.subarray(38).every((x,i)=>x===previous[i+38]),'Early reference frame');
            previous=d.qpos.slice();
            if(physics%137===1){
              const g=task.mj.renderState;
              g.qpos.set(d.qpos);task.mj.mj_fwdPosition(task.model,g);
              for(let j=0;j<2;j++)for(let a=0;a<3;a++)
                check(g.xpos[(33*j+1)*3+a]===d.qpos[j*38+a],'Pelvis misalignment');
            }
          }else check(d.qpos.every((x,i)=>x===previous[i]),'Pose changed away from step');
          if(key==='E192')check(names.includes('Stream.sample'),'Missing sample');
          if(key==='E213')check(names.includes('score.reward'),'Missing reward');
          if(key==='E217'){
            check(names.includes('score.failed')&&physics===4*(records+1),'Termination guard');
            const a=task.snapshot();let off=137*records++;
            for(const b of [a.q,a.v,a.ctrl,a.torque]){history.set(b,off);off+=b.length}
            firstTime??=d.time;
          }
          check(Math.abs(d.time-physics*.005)<1e-10,'Early clock');
          check(s.sim===physics,'Stale detail');
        }
        const result=task.result();
        check(result.steps===records&&counts.E223===1&&counts.E190===counts.E192,'Evaluator count');
        check(counts.C86===counts.C82&&counts.C82===decisions&&counts.C78===1&&counts.E182===1,'Branch count');
        check((counts.E185||0)===Number(['hardware','push'].includes(options.trial)&&task.detail().x2.pushAt<records),'Push guard');
        if(!timed)check(records===500&&decisions===500&&result.done===1&&result.stops===0,'Unexpected early stop');
        const bytes=new Uint8Array(history.buffer,0,137*records*8);
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
        let encoded='';
        if(save){
          for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));
          encoded=btoa(encoded);
        }
        return {row:{...result,clock:options.round,decisions,physics,events,firstTime,counts,
          calls:Object.values(calls).reduce((a,b)=>a+b,0),elapsed:performance.now()-start,
          traceSHA256:hash,versions:task.versions,objects:task.used},encoded};
      },{seed,options,save:!!out});
      if(out)writeFileSync(join(out,rule+'-'+trial+'-'+seed+'.f64.gz'),gzipSync(Buffer.from(encoded,'base64')));
      console.log(JSON.stringify({...row,browser:browser.version()}));
    }
  }
}finally{await browser.close()}
