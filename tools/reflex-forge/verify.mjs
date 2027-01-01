// Compare all upstream trace fields at every frame and replay every inspected
// frame from its observation. Public data are frozen, independent of this rerun.
import {local} from '../dyno/local.mjs';
import * as swing from './upstream.mjs?swing';
import {episodes,upstream,codeOf} from './upstream.mjs';
import {presets,seeds,variants} from '../../docs/lab/reflex-forge/flight.js';
import {strict as assert} from 'node:assert';
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve(process.argv[2]||'reflex-results');
mkdirSync(out,{recursive:true});
const fields=['step','x','y','vx','vy','angle','fuel','cargoX','cargoY','cargoVx','cargoVy','ropeAngle','ropeOmega','windX','fx','fy'];
const columns=[...fields,...Array.from({length:8},(_,i)=>'ray'+i),'gapY1','gapY2',...Array.from({length:8},(_,i)=>'cargoRay'+i),'score','swingScore','swingSum'];
const configs=[
  ['development',seeds(0),'base',true],
  ['unseen',[1,2,3,4].flatMap(seeds),'base',true],
  ['still',seeds(0),'base',false],
  ['floor',seeds(0),'floor',true],
  ['ceiling',seeds(0),'ceiling',true],
];
const rows=[];
const runs=[];
const maxima=Object.fromEntries(columns.map(c=>[c,0]));
const calls={};
let nFrames=0,nEvents=0;
const {page,errors,close,version}=await local();

async function run(key,seed,layout,wind) {
  return page.evaluate(async ({key,seed,layout,wind,fields})=>{
    const {presets,createFlight}=await import('/lab/reflex-forge/flight.js');
    const run=createFlight(key,seed,presets[layout],wind);
    const final=run.to(840),frames=[],counts={};
    for(const s of run.states.slice(1)){
      const {events,obs,action,before,after}=run.inspect(s.step);
      function check(ok,msg){if(!ok)throw Error(msg+' '+key+' '+seed+' @'+s.step)}
      check(JSON.stringify(s)===JSON.stringify(after),'inspection changed state');
      check(obs.step===s.step-1 && before.x.toFixed(1)===obs.x.toFixed(1),'stale input');
      check(action.fx===s.lastFx && action.fy===s.lastFy,'action mismatch');
      check(events[0].id===1073 && events.at(-1).id===1075,'control order');
      const emit=events.findIndex(e=>e.id===1074);
      check(emit>0 && events[emit-1].id===(key==='gen0'?-7:-38),'policy return');
      check(events[emit+1].id===336 && events[emit].data.fx===s.lastFx && events[emit].data.fy===s.lastFy,'dispatch');
      check(events.filter(e=>e.id===377).length===2 && events.filter(e=>e.id===93).length===16,'integrator or ray count');
      check(events.find(e=>e.id===382).data.cargoX===s.cargoX,'cargo');
      check(events.find(e=>e.id===396).data.atPad===Boolean(s.reason.endsWith('delivery')),'pad');
      check(events.find(e=>e.id===1075).data.score===s.score,'score');
      check(events.at(-1).data.swingScore===s.swingScore,'paired score');
      check(events.at(-2).id>2000 && events.at(-2).data.score===s.swingScore,'second engine');
      check(events.find(e=>e.id===2385).data.swingSum===s.swingSum,'absolute swing');
      if(!s.reason.endsWith('delivery')){
        check(events.find(e=>e.id===2327).data.avgSwing===s.swingSum/s.step,'mean swing');
        check(events.find(e=>e.id===2330).data.points===s.swingScore,'new partial score');
      }else{
        check(!events.some(e=>e.id===2327),'partial score after delivery');
        check(events.at(-2).id===(s.passed?2424:2435),'touchdown score');
      }
      if(key!=='gen0'){
        const visits=events.filter(e=>e.id===-18);
        check(visits.length===events.filter(e=>e.id===-17).length && visits.length>=1,'gate iteration');
        check(events.filter(e=>e.id===-19).length===visits.filter(e=>!e.data.skip).length,'gate skip');
        check(events.filter(e=>e.id===-29).length===events.filter(e=>e.id===-28&&e.data.blocked).length,'wall branch');
        check(events.filter(e=>e.id===-13).map(e=>e.data.caller).join(',')==='14,33,36,37','clip caller');
      }
      for(const e of events)counts[e.id]=(counts[e.id]||0)+1;
      frames.push(...fields.map(f=>f==='fx'?s.lastFx:f==='fy'?s.lastFy:s[f]),...s.rays,...s.gateSnapshots.map(g=>g.gapY),...s.cargoRays,s.score,s.swingScore,s.swingSum);
    }
    return {frames,counts,final};
  },{key,seed,layout,wind,fields});
}

try{
  for(const [group,input,layout,wind] of configs){
    for(const policy of variants){
      const ref=episodes(policy,{seeds:input,obstacles:presets[layout],wind});
      const second=swing.episodes(policy,{seeds:input,obstacles:presets[layout],wind});
      assert.equal(ref.passCount,second.passCount);
      runs.push({group,policy,n:input.length,passed:ref.passCount,avgScore:ref.avgScore,avgSwingScore:second.avgScore,failures:ref.failureCounts});
      for(const e of ref.episodes){
        const s=upstream.createInitialState(e.seed,presets[layout],wind);
        const twin=swing.upstream.createInitialState(e.seed,presets[layout],wind);
        const b=second.episodes.find(x=>x.seed===e.seed);
        assert.deepEqual([e.passed,e.steps,e.reason],[b.passed,b.steps,b.reason]);
        assert.deepEqual(e.trace,b.trace,'source engines must produce the same flight');
        const {frames,counts,final}=await run(policy,e.seed,layout,wind);
        assert.equal(frames.length,e.steps*columns.length);
        assert.deepEqual([final.reason,final.score,final.swingScore,final.step],[e.reason,e.score,b.score,e.steps]);
        let cursor=0;
        for(const f of e.trace){
          upstream.stepSim(s,{fx:f.fx,fy:f.fy});
          swing.upstream.stepSim(twin,{fx:f.fx,fy:f.fy});
          const expected=[...fields.map(c=>f[c]),...f.rays,...f.gateYs,...s.cargoRays,s.score,twin.score,twin.swingSum];
          for(let k=0;k<columns.length;k++){
            const d=Math.abs(expected[k]-frames[cursor++]),field=columns[k];
            if(!(d<=1e-9)) throw Error(group+' '+policy+' '+e.seed+' step '+s.step+' '+field+' Δ'+d);
            maxima[field]=Math.max(maxima[field],d);
          }
          nFrames++;
        }
        for(const [id,count] of Object.entries(counts)){
          nEvents+=count; calls[id]=(calls[id]||0)+count;
        }
        rows.push({group,policy,seed:e.seed,layout,wind,passed:e.passed,reason:e.reason,steps:e.steps,score:e.score,swingScore:b.score,
          meanAbsAngle:twin.swingSum/twin.step,peakAbsAngle:Math.max(...e.trace.map(v=>Math.abs(v.ropeAngle))),
          x:s.x,y:s.y,cargoX:s.cargoX,cargoY:s.cargoY,speed:Math.hypot(s.cargoVx,s.cargoVy),angle:s.ropeAngle,omega:s.ropeOmega,fuel:s.fuel});
      }
      console.log(group,policy,ref.passCount+'/'+input.length,ref.avgScore,second.avgScore,JSON.stringify(ref.failureCounts));
    }
  }
  assert.deepEqual(errors,[]);
}finally {await close()}
const keys=Object.keys(rows[0]);
const csv=keys.join(',')+'\n'+rows.map(row=>keys.map(k=>row[k]).join(',')).join('\n')+'\n';
const sha256=s=>createHash('sha256').update(s).digest('hex');
const result={source:'bd16f80ac0af9e481e76219068283aaf3c201b87',swingSource:'40c2f50e6d64e2110b8b684bbdec81a24eead3fc',node:process.version,chrome:version,
  hashes:Object.fromEntries(variants.map(k=>[k,sha256(codeOf(k))])),
  resultsSHA256:sha256(csv),runs,nRuns:rows.length,nFrames,nEvents,nColumns:columns.length,maxima,calls};
console.log('Episodes',rows.length,'frames',nFrames,'events',nEvents,'max Δ',Math.max(...Object.values(maxima)));
writeFileSync(resolve(out,'verification.json'),JSON.stringify(result,null,2)+'\n');
writeFileSync(resolve(out,'results.csv'),csv);

