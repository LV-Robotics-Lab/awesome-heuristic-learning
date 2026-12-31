
// Native reference rows stay in Node. The page receives only configuration keys.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {context} from './context.mjs';

const [site,repo,folder,destination,mode='all']=process.argv.slice(2);
const {browser,page,origin,errors}=await context(site,repo);
const read=name=>JSON.parse(readFileSync(join(folder,name),'utf8'));
const references=read('rows.json');
const groups={},different=[],traces=[],first=new Set();
const stats=read('native.json');
try{
  await page.goto(origin+'/go2-test');
  const runtime=await page.evaluate(async()=>{
    const {init}=await import('/lab/go2/engine.js');
    const {initial,update}=await import('/lab/go2/state.js');
    const d=await init(new AbortController().signal);
    function check(condition,what){if(!condition)throw Error(what)}
    globalThis.compare=(cfg,trace)=>{
      const result=d.direct(cfg);
      check(result.steps===5000&&result.pulses===(cfg.sensor==='no_push'?0:25),'Step count');
      if(!trace)return {result};
      const it=d.run(cfg),paths=new Set(),visited=new Map();
      let event,s=initial(d.info.releases[cfg.seed]);
      let n=0,k=0,read=0,tau=0,heading=0,sample=0,shift=0,written=0,seen=0,anchor=null,changes=0;
      let force=0,push=0,latch=null,decision=null,clipped=0;
      let x=s.xyz[0],sensor=null,extra=null,firstReading=null;
      const bias=({plus15:.15,minus15:-.15,ahead_10cm:.10,ahead_15cm:.15})[cfg.sensor]||0;
      const slope=cfg.sensor==='drift'?.025:0;
      while(n<60000){
        it.requestStops(512);
        for(let i=0;i<512;i++){
          event=it.next().value;
          n++;
          const e=event;
          const old=s;s=update(s,e,cfg);
          visited.set(e.op,(visited.get(e.op)||0)+1);
          for(const call of e.calls)paths.add(call.path);
          if(e.op!=='judge')check(!s.result,'Premature score');
          if(e.op!=='reset'&&e.op!=='advance')check(s.body===old.body&&s.xyz===old.xyz&&s.time===old.time,'Moved between physics steps');
          if(e.op==='reset'){
            check(s.xyz[0]===result.x&&s.xyz[1]===result.y&&s.mu===result.mu,'Draw/pose mismatch');
          }else if(e.op==='read'){
            check(s.k===k&&s.sample===k*.004&&s.truth===x&&s.side===s.xyz[1],'Read stale position');
            check(s.used===null&&s.command===null&&s.corrected===null,'Stale controller output');
            sensor=x+(bias+slope*s.sample);
            if(['offset','exploratory'].includes(cfg.test))check(s.sensor===null,'Early sensor output');
            else check(s.sensor===x,'Bad unmodified input');
            read++;
          }else if(e.op==='inject'){
            check(s.sensor===sensor&&s.used===null,'Sensor value mismatch');
            sample++;
          }else if(e.op==='save'){
            check(s.anchor===sensor&&s.corrected===null&&k===0,'Invalid anchor');anchor=s.anchor;
          }else if(e.op==='subtract'){
            check(s.anchor===anchor&&s.corrected===sensor-anchor&&s.used===null,'Incorrect relative reading');
            shift++;
          }else if(e.op==='heading'){
            check(s.used===(cfg.version===4?sensor-anchor:sensor)&&s.sensor===sensor,'Wrong pose passed to controller');
            if(!firstReading)firstReading=[s.truth,s.sensor,s.used];
            heading++;
          }else if(e.op==='brake'){
            check(latch===null&&s.stop===k*.004,'Unexpected second latch');latch=s.stop;
          }else if(e.op==='torque'){
            check(s.raw.length===12&&s.raw.every(Number.isFinite)&&s.command===null,'Torque order');tau++;
          }else if(e.op==='bounded'){
            const bound=j=>j%3===2?45.43:23.7;
            check(s.command.every((v,j)=>v===Math.max(-bound(j),Math.min(bound(j),s.raw[j]))),'Invalid command clamp');
            if(s.raw.some((v,j)=>v!==s.command[j]))clipped++;
            written++;
          }else if(e.op==='force'){
            force=k>=result.push_tick&&k<result.push_tick+25?result.push_N:0;
            check(s.force===force,'Wrong lateral force');
            if(force)push++;
          }else if(e.op==='advance'){
            check(read===k+1&&written===k+1&&tau===k+1&&s.force===force,'Step before torque or force');
            check(Math.abs(s.time-(k+1)*.004)<1e-8,'Wrong physical time');
            check(Math.abs(s.body[3]-s.xyz[0])<5e-7&&Math.abs(s.body[4]-s.xyz[1])<5e-7,'Body/physics desync');
            check(s.truth===x&&s.sensor===sensor,'Modified old sensor sample after stepping');
            x=s.xyz[0];k++;
          }else if(e.op==='hold'){
            check(s.samples===251&&k===2500&&s.bounds.hold_dist===result.hold_dist,'Hold window');
          }else if(e.op==='judge'){
            check(s.result.ok===result.ok&&s.result.failure===result.failure,'Score mismatch');
          }
          if(event.last)break;
        }
        if(event.last)break;
      }
      check(event.last&&event.digest===result.trace_sha256&&event.steps===5000&&event.pulses===push,'Instrumentation changed dynamics');
      check(k===2500&&shift===(cfg.version===4?k:0)&&heading===(cfg.version>=3?k:0),'Bad controller path');
      check(sample===(['offset','exploratory'].includes(cfg.test)?k:0),'Bad sensor call count');
      check([...paths].some(p=>p.endsWith('mj_step'))&&[...paths].some(p=>p.endsWith('metrics')),'Missing real calls');
      return {result,proof:{n,heading,sample,shift,read,tau,written,k,push,latch,firstReading,clipped,
        paths:paths.size,hash:event.digest,examples:[...paths].filter(p=>p.endsWith('.feet')||p.endsWith('trot'))}};
    };
    return {python:d.info.python,numpy:d.info.numpy};
  });
  let number=0;
  for(const [id,ref] of Object.entries(references)){
    const [test,tag,sensor,rawSeed]=id.split('/'),seed=+rawSeed,version=+tag[1];
    const key=[test,tag,sensor].join('/');
    const trace=mode==='trace'||!first.has(key)||Math.abs(ref.hold_dist-.15)<.002;
    first.add(key);
    if(mode==='first'&&!trace)continue;
    const cfg={test,version,sensor,seed};
    let measured;
    try{measured=await page.evaluate(([cfg,t])=>globalThis.compare(cfg,t),[cfg,trace])}
    catch(e){console.error('Failed on',id);throw e}
    const {result:r,proof}=measured;
    if(proof)traces.push({id,...proof});
    const g=groups[key]??={n:0,ok:0,native:0,verdict:0,reason:0,hash:0,trace:0,maxEndM:0,maxHoldM:0,maxYawDeg:0,maxSpeed:0};
    g.n++;g.trace+=Number(trace);g.ok+=Number(r.ok);g.native+=Number(ref.ok);g.verdict+=Number(r.ok===ref.ok);
    g.reason+=Number(r.failure===ref.failure);g.hash+=Number(r.trace_sha256===ref.trace_sha256);
    g.maxEndM=Math.max(g.maxEndM,Math.abs(r.end_dist-ref.end_dist));
    g.maxHoldM=Math.max(g.maxHoldM,Math.abs(r.hold_dist-ref.hold_dist));
    g.maxYawDeg=Math.max(g.maxYawDeg,Math.abs(r.hold_yaw-ref.hold_yaw));
    g.maxSpeed=Math.max(g.maxSpeed,Math.abs(r.hold_speed-ref.hold_speed));
    if(r.ok!==ref.ok||r.failure!==ref.failure)
      different.push({id,chrome:r.failure,native:ref.failure,chromeDist:r.hold_dist,nativeDist:ref.hold_dist});
    number++;
    if(number%100===0||g.n===1)console.log(number,key,g.ok,g.verdict,different.length,traces.length);
  }
  assert.deepEqual(errors,[]);
  const report={revision:stats.revision,native:stats.environment,browser:browser.version(),...runtime,
    runs:number,traced:traces.length,groups,different,traces};
  writeFileSync(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log('Checked',number,'Traced',traces.length,'Different',different.length);
}finally{await browser.close()}
