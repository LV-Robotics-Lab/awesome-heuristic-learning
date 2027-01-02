// Serve docs/ on loopback before running. Only pinned source files are mocked.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {sha} from '../../docs/lab/backer-go2/source.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [repo,temp,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const {results,...meta}=JSON.parse(await readFile(join(temp,'runs.json')));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  const allowed=new Map(Object.keys(meta.pins).map(f=>['/media/sources/backer-go2/'+f,join(repo,f)]));
  await page.route('**/media/sources/backer-go2/**',r=>{
    const path=allowed.get(new URL(r.request().url()).pathname);
    return path?r.fulfill({path}):r.abort();
  });
  await page.route('**/native-pairs/*',r=>{
    const basename=new URL(r.request().url()).pathname.split('/').at(-1);
    return /^(10\d\d|20[012]\d)\.bin$/.test(basename)?r.fulfill({path:join(temp,basename)}):r.abort();
  });
  await page.route('**/backer-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Go2</title>'}));
  await page.goto(new URL('backer-test',base).href);
  await page.route('**/match.mjs',r=>r.fulfill({contentType:'text/javascript',body:`
    import {init} from './lab/backer-go2/engine.js';
    try{
      const task=await init();
      let ctrl;
      const step=globalThis.backerStep;
      globalThis.backerStep=(op,buffer)=>{
        if(op===2){
          const b=buffer.getBuffer('f64');
          try{ctrl=b.data.slice(55,67)}finally{b.release()}
        }
        step(op,buffer);
      };
      self.onmessage=async({data:seed})=>{
        try{
          const data=new Float64Array(await (await fetch('/native-pairs/'+seed+'.bin')).arrayBuffer());
          const base=task.original(seed);
          delete base.telemetry_tail;
          task.start(seed);
          let traced,steps=0,commands=0,firstMismatch=null,peakP=0,peakU=0,peakBase=0,pulses=0;
          for(;;){
            const {step,q,rows,result}=task.tick();
            if(result){traced=result;break}
            if(step!==steps++)throw Error('Missing physics step');
            commands+=rows.filter(([n])=>n===442).length;
            pulses+=rows.filter(([n])=>n===389||n===395).length;
            const offset=step*31;
            if(offset>=data.length)continue;
            const diff=q.map((x,i)=>Math.abs(x-data[offset+i]));
            const p=Math.max(...diff),u=Math.max(...ctrl.map((x,i)=>Math.abs(x-data[offset+19+i])));
            if(!Number.isFinite(p+u))throw Error('Nonfinite step');
            peakP=Math.max(peakP,p);peakU=Math.max(peakU,u);
            peakBase=Math.max(peakBase,Math.hypot(...diff.slice(0,3)));
            if(!firstMismatch&&(p>1e-8||u>1e-8))firstMismatch=step+1;
          }
          postMessage({base,traced,steps,commands,pulses,nativeSteps:data.length/31,firstMismatch,peakP,peakU,peakBase});
        }catch(err){postMessage({error:String(err)})}
      };
      postMessage({pyodide:task.py.version,numpyWasm:task.py.runPython('np.__version__')});
    }catch(err){postMessage({error:String(err)})}
  `}));
  const wasm=await page.evaluate(()=>{
    const w=new Worker('/match.mjs',{type:'module'});
    window.run=seed=>new Promise((ok,bad)=>{
      w.onmessage=({data})=>data.error?bad(Error(data.error)):ok(data);
      w.onerror=err=>bad(Error(err.message));
      if(seed)w.postMessage(seed);
    });
    return window.run();
  });

  const trials=[];
  for(const {archive,native} of results){
    const seed=native.seed;
    const {base,traced,steps,nativeSteps,commands,pulses,firstMismatch,peakP,peakU,peakBase}=
      await page.evaluate(s=>window.run(s),seed);
    assert.deepEqual(base,traced);
    assert.equal(commands,Math.ceil(steps/2));
    const record=r=>[r.pass,r.reasons,r.path_x_m,r.lat_err_m,r.final_yaw_err_deg,r.fall_time];
    const same=(a,b)=>Object.keys(a).every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
    trials.push({seed,nativeSteps,steps,commands,pulses,archive:archive&&record(archive),native:record(native),chrome:record(traced),
      matchesArchive:archive&&same(traced,archive),matchesNative:same(traced,native),firstMismatch,peakP,peakU,peakBase});
    console.log(seed,steps,archive?.pass,native.pass,traced.pass,firstMismatch,peakP,peakU);
  }
  function report(trials,archived){
  const sum=f=>trials.reduce((s,t)=>s+ +f(t),0);
  const diff=what=>trials.filter(t=>t[what][0]!==t.chrome[0]).map(t=>t.seed);
  const passes=what=>({passed:sum(t=>t[what][0]),upright:sum(t=>t[what][5]===null)});
  const metrics={
    archive:archived?passes('archive'):null,native:passes('native'),chrome:passes('chrome'),
    differentNative:diff('native'),differentArchive:archived?diff('archive'):null,
    sameReportNative:sum(t=>t.matchesNative),sameReportArchive:archived?sum(t=>t.matchesArchive):null,
    reportsUnchangedByProbes:trials.length,steps:sum(t=>t.steps),nativeSteps:sum(t=>t.nativeSteps),
    pairedSteps:sum(t=>Math.min(t.steps,t.nativeSteps)),policyCalls:sum(t=>t.commands),kicks:sum(t=>t.pulses),
    maxBaseDistanceM:Math.max(...trials.map(t=>t.peakBase)),
    fullTrajectoriesWithin1eMinus8:sum(t=>t.firstMismatch===null&&t.nativeSteps===t.steps)
  };
  return metrics;
  }
  const metrics=report(trials.filter(t=>t.seed<2000),true);
  const legLoss=report(trials.filter(t=>t.seed>=2000),false);
  console.log(metrics,legLoss);
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify({
    sha,...meta,chrome:browser.version(),...wasm,metrics,legLoss,
    columns:['pass','reasons','path_x_m','lat_err_m','final_yaw_err_deg','fall_time'],
    trials
  },null,2)+'\n');
}finally{await browser.close()}
