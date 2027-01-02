// Run native simulations and the served browser worker sequentially.
import {start} from '../nero/chrome.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const origin=new URL('./lab/push-alphabet/',process.env.BASE||'http://127.0.0.1:4325/');
const upstream=process.argv[2],out=process.argv[3];
if(!upstream)throw Error('Pass the checkout of ehehee/push-alphabet');
const cases=[['HI',0,8000],['HI',1,8000],['HI',2,8000],['I',0,8000],['AI',0,1500],['AUTOLAB',7,1500],
  ['HI',0,1],['AUTOLAB',7,1]];
const reference=fileURLToPath(new URL('./native.py',import.meta.url));
const runs=[];
const report={source:'https://github.com/ehehee/push-alphabet/tree/1a807faed517dec58a3d09b6308d8002dcadc18e',
  environment:'CPU Preview. Kinematic pushers and reach maps. Serial scheduling in both runtimes.',
  comparison:'Each native step_frames endpoint compared with the browser at the same substep, including all block XYZ, wxyz, pusher XYZ and block speeds. The last two tests deliberately stop after one planning step.',
  tolerance:1e-8,cases:runs};
const browser=await start();
try{
  report.browser=browser.version();
  const page=await browser.newPage();
  await page.goto(new URL('bridge.py',origin).href);
  for(const [word,seed,budget] of cases){
    const fixture=process.env.PA_REFERENCE_DIR&&word==='AUTOLAB'&&budget===1500?
      process.env.PA_REFERENCE_DIR+'/native-AUTOLAB-7-1500.json':null;
    const native=JSON.parse(fixture?readFileSync(fixture,'utf8'):execFileSync(process.env.PYTHON||'python3',['-B',reference,upstream,word,String(seed),String(budget)],
      {encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:25*1024*1024,timeout:600000}));
    report.native=native.versions;
    const result=await page.evaluate(({word,seed,budget,times})=>new Promise((resolve,reject)=>{
      const worker=new Worker('./worker.js',{type:'module'});
      const samples=[],markers={},order=new Set();
      let stops=0,frames=0,steps=0,prev=null,ready,frame,assign=0,nCandidates=0,simulatePaths=false;
      const timeout=setTimeout(()=>fail('timeout'),600000);
      const fail=why=>{worker.terminate();clearTimeout(timeout);reject(Error(why))};
      worker.onerror=e=>fail(e.message);
      worker.onmessage=({data:d})=>{
        try{
          if(d.type==='error')return fail(d.why);
          if(d.type==='ready'){
            ready=d.info;
            worker.postMessage({type:'start',seq:1,count:128,payload:{word,seed,budget}});return;
          }
          if(d.type!=='batch')return;
          for(const e of d.batch){
            stops++;
            const ref=ready.points[e.pos-1];
            if(e.marker!==ref.key||e.line!==ref.n||!ready.files[ref.path].split('\n')[ref.n-1]?.trim())
              throw Error('Unsupported source position '+e.marker);
            if(!e.owner?.includes('preview'))throw Error('No Python stack');
            for(const c of e.calls){
              if(c.path.endsWith('mj_step'))steps+=c.n;
              if(c.path.includes('_rollout')&&c.path.endsWith('mj_step'))simulatePaths=true;
            }
            if(e.marker==='assign')assign++;
            if(e.marker==='candidates'){
              if(e.options.length!==e.v[1])throw Error('Candidate count');
              nCandidates+=e.v[1];
            }
            if(e.frame){
              if(frame&&Math.abs(e.frame.t-frame.t-.034)>1e-9)throw Error('Discontinuous physics');
              frame=e.frame;
              if(e.marker==='frame')frames++;
              if(Math.abs(frame.t-times[samples.length])<1e-9)
                samples.push([frame.t,...frame.b,...frame.hands.flat(),...frame.speeds]);
            }
            markers[e.marker]=(markers[e.marker]||0)+1;
            order.add(e.marker);
            if(!frame)throw Error('No initial pose');
            if(e.last){
              if(e.marker!=='score'||!prev||prev.marker!=='check'||!assign||markers.check!==word.length||steps!==e.steps)
                throw Error('Missing final observations or MuJoCo step mismatch '+steps+'/'+e.steps);
              delete e.result.wall_s;
              clearTimeout(timeout);worker.terminate();
              resolve({samples,summary:e.result,stats:{gate:ready.gate,stops,frames,steps,nCandidates,simulatePaths,markers}});return;
            }
            prev=e;
          }
          worker.postMessage({type:'next',seq:1,count:128});
        }catch(e){fail(e.message)}
      };
      worker.postMessage({type:'boot'});
    }),{word,seed,budget,times:native.samples.map(a=>a[0])});
    const stats={...result.stats};
    let max=0,first=null;
    result.samples.forEach((s,i)=>{
      const n=native.samples[i];assert.equal(s.length,n.length);
      s.forEach((v,j)=>{
        const err=Math.abs(v-n[j]);
        if(err>1e-8&&!first)first=Number(s[0].toFixed(3));
        max=Math.max(max,err);
      });
    });
    let matches=true;
    try{assert.deepEqual(result.summary,native.summary)}catch{matches=false}
    const item={word,seed,budget,success:result.summary.success,plannerSteps:result.summary.planner_steps,
      matchedSummary:matches,nativeEndpoints:native.samples.length,comparedEndpoints:result.samples.length,
      maxAbsDifference:max,firstDifferenceAboveToleranceSeconds:first,
      hits:result.summary.n_placed,letters:result.summary.letters,...stats};
    if(!matches)item.nativeSummary=native.summary;
    runs.push(item);
    console.log(word,seed,budget,'success',item.success,'matches',matches,'n',item.comparedEndpoints,'/',item.nativeEndpoints,'max',max);
    if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n');
    if(budget===1)assert.equal(result.summary.planner_steps,1);
    else assert.ok(stats.nCandidates&&stats.simulatePaths);
  }
  for(const run of runs)assert.ok(run.matchedSummary&&run.maxAbsDifference<1e-7&&run.nativeEndpoints===run.comparedEndpoints);
}finally{await browser.close()}
