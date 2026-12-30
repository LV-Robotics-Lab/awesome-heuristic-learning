// Run the browser controller from its actual input, then compare with native.py.
import assert from 'node:assert/strict';
import {readFileSync,appendFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './harness.mjs';
import {upstream,revision,local} from '../../docs/lab/billiards/manifest.js';

const named=process.argv.slice(2).filter(v=>!v.startsWith('--'));
const native=JSON.parse(readFileSync(new URL('./native.json',import.meta.url)));
const snapshots=process.env.BILLIARDS_SNAPSHOTS;
assert.equal(upstream['solution.py'],native.policy);
assert.equal(local['rgb.bin'],native.observations);
const ids=r=>r.group+'-'+r.seed, flags=process.argv.slice(2);
const selected=named.length?native.rows.filter(r=>named.includes(ids(r))):native.rows;
assert.equal(selected.length,named.length||600);
const rows=[],examples={},summary={revision,policy:native.policy,camera:native.observations};
const resume=process.env.BILLIARDS_LOG;
const diff=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const {page,origin,browser,close,errors}=await launch();
const started=Date.now();
try{
  await page.goto(origin+'/__billiards__.html');
  await page.evaluate(()=>{
    window.shot=q=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Worker timeout')),90000);
      if(!q.group){
        window.w?.terminate();
        window.w=new Worker('/__billiards__.mjs',{type:'module'});
      }
      w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
      w.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data.result)};
      w.postMessage(q);
    });
  });
  for(const [i,reference] of selected.entries()){
    if(i%100===0){
      const {versions}=await page.evaluate(()=>shot({}));
      summary.browser={chrome:browser.version(),...versions};
      console.log('Ready',i,summary.browser.chrome);
    }
    const {group,seed}=reference,key=ids(reference);
    const check=snapshots&&resolve(snapshots,key);
    const trace=check&&existsSync(check+'.json');
    const data=trace?readFileSync(check+'.f64').toString('base64'):null;
    const r=await page.evaluate(async({group,seed,data})=>{
      const row=await shot({group,seed,trace:!!data});
      if(data){
        const expected=new Float64Array(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
        const got=row.detail.frames;
        if(got.length!==expected.length)throw Error('Wrong trajectory length');
        delete row.detail.frames;
        let max=0,sum=0,worst=-1;
        for(let i=0;i<got.length;i++){
          const d=Math.abs(got[i]-expected[i]);
          if(d>max){max=d;worst=i}
          sum+=d*d;
        }
        const nq=got.length/1880;
        const limits={armRadians:0,fingerMeters:0,centerMeters:0,rotationRadians:0,
          centerAtImpactMeters:0,centerThroughFirstBallMeters:0};
        const hit=row.detail.contacts.find(([a,b])=>a==='tip'&&b==='orb0')?.[2];
        const first=row.detail.contacts.find(([a,b])=>a==='orb0'&&b.startsWith('orb'))?.[2];
        for(let k=0;k<1880;k++){
          const offset=k*nq,time=(10*k+1)*.0005;
          for(let j=0;j<9;j++){
            const field=j<7?'armRadians':'fingerMeters';
            limits[field]=Math.max(limits[field],Math.abs(got[offset+j]-expected[offset+j]));
          }
          for(let j=offset+9;j<offset+nq;j+=7){
            const d=Math.hypot(got[j]-expected[j],got[j+1]-expected[j+1],got[j+2]-expected[j+2]);
            limits.centerMeters=Math.max(limits.centerMeters,d);
            if(time<=hit)limits.centerAtImpactMeters=Math.max(limits.centerAtImpactMeters,d);
            if(time<=first)limits.centerThroughFirstBallMeters=Math.max(limits.centerThroughFirstBallMeters,d);
            let plus=0,minus=0;
            for(let n=j+3;n<j+7;n++){
              plus+=(got[n]+expected[n])**2;minus+=(got[n]-expected[n])**2;
            }
            const angle=4*Math.asin(Math.min(1,.5*Math.sqrt(Math.min(plus,minus))));
            limits.rotationRadians=Math.max(limits.rotationRadians,angle);
          }
        }
        row.detail.limits=limits;
        row.detail.maxQposError=max;
        row.detail.maxAt=worst;
        row.detail.rmsQposError=Math.sqrt(sum/got.length);
      }
      return row;
    },{group,seed,data});
    const sameOutcome=r.ok===reference.ok,sameSunk=r.sunk.join()===reference.sunk.join();
    const record={group,seed,ok:r.ok,sunk:r.sunk,steps:r.step,sameOutcome,sameSunk,
      velocityError:diff(reference.velocity,r.velocity),hitError:Math.abs(reference.hit-r.hit),peakError:Math.abs(reference.peak-r.peak)};
    for(const k of ['velocityError','hitError','peakError'])assert.ok(Number.isFinite(record[k]));
    if(trace){
      const expected=JSON.parse(readFileSync(check+'.json')),d=r.detail;
      assert.deepEqual(d.balls,expected.balls,key+' layout');
      assert.ok(d.paths.some(p=>p.endsWith('play › connectedComponentsWithStats')),JSON.stringify(d.paths.slice(0,6)));
      assert.equal(d.counts.mj_step,18800);
      assert.ok(Number.isFinite(d.rmsQposError));
      const order=contacts=>contacts.map(x=>x.slice(0,2).join('/')).join(' ');
      const sameOrder=order(d.contacts)===order(expected.contacts);
      const summary={maxAbsolute:d.limits,contactSequenceMatches:sameOrder,
        maxContactTimeDelta:sameOrder?diff(d.contacts.map(x=>x[2]),expected.contacts.map(x=>x[2])):null,
        centerError:diff(d.centers.flat(),expected.centers.flat()),finalPositionError:diff(d.positions.flat(),expected.positions.flat()),
        contactSequenceAndTimesMatch:JSON.stringify(d.contacts)===JSON.stringify(expected.contacts),
        contacts:d.contacts,blocks:d.blocks};
      if(seed===918240612){summary.monitor=d.paths;summary.calls=d.counts;summary.operations=d.kinds}
      examples[key]=summary;
      console.log(key,r.ok,r.sunk,'max',JSON.stringify(summary.maxAbsolute),'dt',summary.maxContactTimeDelta);
    }
    if(!sameOutcome||!sameSunk)console.log('Different final state',key,record);
    rows.push(record);
    if(resume)appendFileSync(resume,JSON.stringify({record,example:examples[key]})+'\n');
    if((i+1)%20===0)console.log('Verified',i+1,'elapsed',Math.round((Date.now()-started)/1000));
  }
  assert.deepEqual(errors,[]);
  Object.assign(summary,{layouts:rows.length,steps:rows.reduce((n,r)=>n+r.steps,0),
    successful:rows.filter(r=>r.ok).length,matchingOutcome:rows.filter(r=>r.sameOutcome).length,
    matchingSunk:rows.filter(r=>r.sameSunk).length,measuredTrajectories:Object.keys(examples).length});
  for(const k of ['velocityError','hitError','peakError'])summary['max'+k[0].toUpperCase()+k.slice(1)]=Math.max(...rows.map(r=>r[k]));
  console.log(JSON.stringify(summary));
  if(flags.includes('--write')){
    assert.equal(rows.length,600);
    writeFileSync(new URL('./browser.json',import.meta.url),JSON.stringify({...summary,examples,rows})+'\n');
  }
}finally{await close()}
