// Compare the interactive trial to a separate native simulation, with a
// pause after Python's real action return and before the scored physics step.
import {launch,site} from './context.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('trial.mjs reference-directory output-directory');
const {pin,probes}=JSON.parse(await readFile(join(src,'anchors.json')));
const {browser,page,errors}=await launch();
const report={pin,chrome:browser.version(),cases:[]};
await mkdir(out,{recursive:true});
const max=(a,b)=>{
  if(a==null||b==null){assert.equal(a,b);return 0}
  assert.equal(a.length,b.length);
  return Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
};
try{
  await page.goto(new URL('lab/push-golf/bridge.py',site).href);
  for(const {n,seed,index,target,pair} of probes){
    const b=await page.evaluate(async ({n,seed,index,target})=>{
      if(window.n!==n){
        window.controller?.terminate();
        window.n=n;
        window.controller=new Worker(new URL('worker.js?bytes='+n,location.href),{type:'module'});
        window.needsLoad=true;
      }
      const worker=window.controller,epoch=seed;
      function ask(cmd){
        return new Promise((ok,fail)=>{
          worker.onerror=e=>fail(Error(e.message));
          worker.onmessage=({data:d})=>{
            if(d.kind==='progress')return;
            if(d.kind==='failure'||d.message)fail(Error(d.message));
            else ok(d);
          };
          worker.postMessage({...cmd,epoch});
        });
      }
      if(window.needsLoad){await ask({kind:'load'});window.needsLoad=false}
      const start=(await ask({kind:'start',seed})).items[0];
      const tick=async()=>(await ask({kind:'advance'})).items[0];
      const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
      let head=start;
      for(let j=0;j<index;j++){
        if(head.end)throw Error('Premature stop');
        await tick();head=await tick();
      }
      const action=await tick();
      if(action.issued!==index||action.kind!=='action')throw Error('Incorrect boundary');
      const reply=await ask({kind:'trial',ticket:13,seed,index,target});
      if(reply.epoch!==epoch||reply.ticket!==13)throw Error('Trial revision');
      for(const b of reply.pair){
        if(!same(b.initial,head.state)||!same(b.start,head.obs)||
            (n===360&&!same(b.image,head.pixels))||!same(action.target,b.original)||
            !same(b.track[9],b.state.slice(0,2)))throw Error('Initial state or sensor discrepancy');
      }
      const [a,b]=reply.pair;
      if(!same(a.action,a.original)||!same(b.action,target))throw Error('Target discrepancy');
      const after=await tick();
      if(!same(after.state,a.state)||after.coverage!==a.overlap||after.events.length!==1||
          after.events[0].key!=='step'||!same(after.events[0].data[0],a.action))throw Error('Official trace changed');
      if(after.end){
        if(a.following!==null)throw Error('No further policy call');
      }else{
        const next=await tick();
        if(!same(next.target,a.following)||next.events[0].key!=='read')throw Error('Next target changed');
      }
      return reply.pair.map(({action,track,state,overlap,following})=>({action,track,state,overlap,following}));
    },{n,seed,index,target});
    const result={n,seed,issued:index,target,independent:true};
    for(const [i,ref] of pair.entries()){
      const m=b[i],kind=i?'trial':'policy';
      result[kind]={
        native:ref.action,chrome:m.action,
        nativeNext:ref.following,chromeNext:m.following,
        maxTarget:max(m.action,ref.action),maxNext:max(m.following,ref.following),
        maxTrack:max(m.track.flat(),ref.track.flat()),maxState:max(m.state,ref.state),
        overlapNative:ref.overlap,overlapChrome:m.overlap,
        delta:Math.abs(m.overlap-ref.overlap)
      };
    }
    report.cases.push(result);
    console.log(n,seed,index,result.policy.maxTarget,result.policy.maxNext,result.trial.maxNext,
      Math.max(result.policy.maxTrack,result.trial.maxTrack),Math.max(result.policy.delta,result.trial.delta));
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'trials.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
