// Compare all upstream trace fields at every frame and replay every inspected
// frame from its observation. Public data are frozen, independent of this rerun.
import {local} from '../dyno/local.mjs';
import {episodes,upstream,codeOf} from './upstream.mjs';
import {presets,seeds,variants} from '../../docs/lab/reflex-forge/flight.js';
import {strict as assert} from 'node:assert';
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve(process.argv[2]||'reflex-results');
mkdirSync(out,{recursive:true});
const fields=['step','x','y','vx','vy','angle','fuel','cargoX','cargoY','cargoVx','cargoVy','ropeAngle','ropeOmega','windX','fx','fy'];
const columns=[...fields,...Array.from({length:8},(_,i)=>'ray'+i),'gapY1','gapY2',...Array.from({length:8},(_,i)=>'cargoRay'+i),'score'];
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
      if(key!=='gen0'){
        const visits=events.filter(e=>e.id===-18);
        check(visits.length===events.filter(e=>e.id===-17).length && visits.length>=1,'gate iteration');
        check(events.filter(e=>e.id===-19).length===visits.filter(e=>!e.data.skip).length,'gate skip');
        check(events.filter(e=>e.id===-29).length===events.filter(e=>e.id===-28&&e.data.blocked).length,'wall branch');
        check(events.filter(e=>e.id===-13).map(e=>e.data.caller).join(',')==='14,33,36,37','clip caller');
      }
      for(const e of events)counts[e.id]=(counts[e.id]||0)+1;
      frames.push(...fields.map(f=>f==='fx'?s.lastFx:f==='fy'?s.lastFy:s[f]),...s.rays,...s.gateSnapshots.map(g=>g.gapY),...s.cargoRays,s.score);
    }
    return {frames,counts,final};
  },{key,seed,layout,wind,fields});
}

try{
  for(const [group,input,layout,wind] of configs){
    for(const policy of variants){
      const ref=episodes(policy,{seeds:input,obstacles:presets[layout],wind});
      runs.push({group,policy,n:input.length,passed:ref.passCount,avgScore:ref.avgScore,failures:ref.failureCounts});
      for(const e of ref.episodes){
        const s=upstream.createInitialState(e.seed,presets[layout],wind);
        const {frames,counts,final}=await run(policy,e.seed,layout,wind);
        assert.equal(frames.length,e.steps*columns.length);
        assert.deepEqual([final.reason,final.score,final.step],[e.reason,e.score,e.steps]);
        let cursor=0;
        for(const f of e.trace){
          upstream.stepSim(s,{fx:f.fx,fy:f.fy});
          const expected=[...fields.map(c=>f[c]),...f.rays,...f.gateYs,...s.cargoRays,s.score];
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
        rows.push({group,policy,seed:e.seed,layout,wind,passed:e.passed,reason:e.reason,steps:e.steps,score:e.score,
          x:s.x,y:s.y,cargoX:s.cargoX,cargoY:s.cargoY,speed:Math.hypot(s.cargoVx,s.cargoVy),angle:s.ropeAngle,omega:s.ropeOmega,fuel:s.fuel});
      }
      console.log(group,policy,ref.passCount+'/'+input.length,ref.avgScore,JSON.stringify(ref.failureCounts));
    }
  }
  assert.deepEqual(errors,[]);
}finally {await close()}
const keys=Object.keys(rows[0]);
const csv=keys.join(',')+'\n'+rows.map(row=>keys.map(k=>row[k]).join(',')).join('\n')+'\n';
const sha256=s=>createHash('sha256').update(s).digest('hex');
const result={source:'bd16f80ac0af9e481e76219068283aaf3c201b87',node:process.version,chrome:version,
  hashes:Object.fromEntries(variants.map(k=>[k,sha256(codeOf(k))])),
  resultsSHA256:sha256(csv),runs,nRuns:rows.length,nFrames,nEvents,nColumns:columns.length,maxima,calls};
console.log('Episodes',rows.length,'frames',nFrames,'events',nEvents,'max Δ',Math.max(...Object.values(maxima)));
writeFileSync(resolve(out,'verification.json'),JSON.stringify(result,null,2)+'\n');
writeFileSync(resolve(out,'results.csv'),csv);

