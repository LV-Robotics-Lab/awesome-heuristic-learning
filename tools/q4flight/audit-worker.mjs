import {createFlight} from '/lab/q4flight/flight.js';
import {load} from '/lab/q4flight/source.js';
import {sha} from '/lab/q4flight/pins.js';
import {recorder} from '/lab/q4flight/audit.js';

function require(ok,message){if(!ok)throw Error(message)}
const report=message=>self.postMessage({progress:message});
async function fingerprint(view){
  const sum=await crypto.subtle.digest('SHA-256',view);
  return Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
}

// Re-exercise the actual page scheduler. The normal verifier runs the untouched
// fast loop. Here combine skips, manual stops and the same observed ticks as the UI.
function gallery(lib,rows,fast,tuning){
  const trial=createFlight(lib),out={starts:0,crossings:0,markers:0,maxAxisErrorMm:0,maxGapDeltaMm:0,contacts:[]};
  function checkRecord(r){
    require(r.segment?.length===6,'Missing witness points');
    const a=r.segment,mm=1000*Math.hypot(a[0]-a[3],a[1]-a[4],a[2]-a[5]);
    out.markers++;
    out.maxAxisErrorMm=Math.max(out.maxAxisErrorMm,Math.abs(mm-Math.abs(r.mm)));
  }
  try{
    for(const row of rows.reference){
      trial.reset({mode:'tuned',seed:row.seed??null});
      trial.line();trial.complete();
      for(const ms of [1144,2686,2687,13000,24000])trial.seek(ms);
      const s=trial.packet();
      require(s.verdict?.goal&&s.verdict.contacts===0&&s.cross.length===16,'Page trajectory failed');
      require(s.inversions===101&&s.verdict.gapMm===row.gapMm,'Changed minimum');
      for(const [i,r] of s.records.entries()){
        checkRecord(r);
        out.maxGapDeltaMm=Math.max(out.maxGapDeltaMm,Math.abs(r.mm-row.portalGapsMm[i]));
      }
      out.starts++;out.crossings+=s.cross.length;
      if(out.starts%8===0)report('Page trials '+out.starts);
    }
    for(const mode of ['zero','tight']){
      trial.reset({mode,seed:null});trial.seek(24000);
      const s=trial.packet();checkRecord(s.records[0]);
      require(s.contact?.depth<0&&s.trace.ops.at(-1).key==='m137','Missing page contact');
      out.contacts.push({mode,...s.contact});
    }
    out.raw=[];
    for(const mode of ['fit1','fit2','fit3']){
      trial.reset({mode,seed:null,trials:tuning.trials});trial.seek(24000);
      const s=trial.packet();
      out.raw.push({mode,minimumMm:s.verdict?.gapMm,contact:s.contact,passes:s.cross.length,rolls:s.inversions});
    }
    require(out.maxGapDeltaMm===0&&out.maxAxisErrorMm<.0001,'Witness accuracy');
    return out;
  }finally{trial.close()}
}

// One uninstrumented control tick vs one watched tick on independent plants.
// The trace checks the full event path and the post-integration readings.
async function watch(lib,fast){
  const {course,policy,physics}=lib;
  const [normal,observed]=[0,1].map(()=>physics.createPlant(course.RING,4,true));
  const a=normal.create(),b=observed.create();
  const pilot=policy.circuitController(a),other=policy.circuitController(b);
  const count=fast?2700:course.LAP_MS;
  const poses=new Float64Array(count*29),requests=new Float64Array(4);
  const raw=a.step.bind(a);
  a.step=request=>{requests.set(request);raw(request)};
  let errors=0,n=0,substeps=0,visits=0,largest=0;
  const keys={},branches={},shown={};
  const state=craft=>[...craft.position.toArray(),...craft.orientation.toArray(),...craft.velocity.toArray(),
    ...craft.rate.toArray(),...craft.phase,...craft.rotorSpeed,...craft.force];
  try{
    for(let ms=0;ms<count;ms++){
      pilot(ms);
      const actual=[],begin=substeps;let call=0;
      for(const evt of other.watch(ms)){
        visits++;keys[evt.key]=(keys[evt.key]||0)+1;
        if(evt.key==='c43')branches[evt.value[1]]=(branches[evt.value[1]]||0)+1;
        if(evt.key==='c98')actual[evt.value[0]]=evt.value[evt.value[0]+1];
        if(evt.key==='m105')substeps++;
        if(evt.key==='m123')call+=evt.calls.reduce((sum,c)=>sum+c.n,0);
        if(evt.key==='m128')shown[evt.value[0]]=evt.value[3]*1000;
      }
      require(substeps===begin+4&&actual.length===4,'Substep count at '+ms);
      require(call<=140,'Trace count');
      const want=[...state(a),...requests],got=[...state(b),...actual];
      for(let k=0;k<want.length;k++){
        const gap=Math.abs(want[k]-got[k]);
        if(!Number.isFinite(gap))throw Error('Non-finite value');
        if(gap>0)errors++;
        largest=Math.max(largest,gap);
      }
      poses.set(got,n); n+=got.length;
    }
    require(errors===0&&substeps===4*count,'Generator changed the result');
    require(JSON.stringify(a.metrics())===JSON.stringify(b.metrics()),'Changed minima');
    require(keys.m123>0&&keys.m133===4*count&&branches[0]&&branches[1]&&branches[2],'Uncovered branches');
    return {count,n,substeps,visits,errors,largest,keys,branches,sha256:await fingerprint(poses),metrics:b.metrics(),shown};
  }finally{normal.close();observed.close()}
}

self.onmessage=async({data:{fast}})=>{
  let lib;
  try{
    const hashes={},jobs=[];
    const observed=recorder((type,data)=>jobs.push(fingerprint(data).then(h=>hashes[type]=h)));
    lib=await load((n,len)=>report(n+'/'+len),true,fast);
    const {report:tuning}=await lib.tune();
    report('Tuning complete');
    const trace=await watch(lib,fast);
    report('Matched the observed ticks '+trace.count);
    const {results}=await lib.verify();
    await Promise.all(jobs);
    const page=gallery(lib,observed.rows,fast,tuning);
    self.postMessage({complete:{engine:'chrome',sha,fast,...observed,report:tuning,results,trace,hashes,page}});
  }catch(e){self.postMessage({error:String(e)+'\n'+e.stack})}
  finally{lib?.close()}
};
