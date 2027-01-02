// Compare full routes and counters to independent C++ runs. The original
// archive includes objectives and counters but omits the paths themselves.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pins,revision} from '../../docs/lab/kori-routes/engine.js';

const [dir,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const oracle=JSON.parse(await readFile(resolve(dir,'native.json'),'utf8'));
if(Object.keys(oracle).length!==525)throw Error('Expected all 525 runs');
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  await page.route('**/route-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Routing</title>'}));
  await page.goto(new URL('route-test',base).href);
  await page.evaluate(async()=>{
    const {init}=await import('./lab/kori-routes/engine.js');
    const {snapshot}=await import('./lab/kori-routes/map.js');
    const {describe}=await import('./lab/kori-routes/guide.js');
    const {run,data}=await init();
    const labels={tsp:describe('tsp',x=>x),cvrp:describe('cvrp',x=>x)};
    window.check=key=>{
      const [task,name,mode,seed]=key.split(':');
      const {fields,routes,matched,cost,original,events}=run(task,name,+mode,+seed);
      const t=task==='tsp';
      for(let i=1;i<events.length;i++){
        const e=events[i],p=events[i-1];
        if(p.used>e.used||e.best&&p.best&&p.best<e.best||e.used>fields.at(-1))throw Error(key+' monotonicity');
        if(e.line===(t?106:222)&&e.args[0]!==e.best)throw Error(key+' incumbent');
      }
      const scene=data[task][name];
      let served=0,checks=0;
      for(const e of events){
        if(!labels[task].has(e.line))throw Error(key+' missing guide '+e.line);
        const frame=snapshot(scene,e);
        if(frame.status.size!==e.routes.reduce((s,r)=>s+r.length,0))throw Error(key+' duplicated stop');
        if(e.output||e.line===(t?106:222)||e.line===(t?111:229)){
          if(frame.bad||frame.paths.length!==scene.fleet||frame.length!==e.best||
            frame.status.size!==scene.points.length-Number(!t))throw Error(key+' map score');
          checks++;
        }
        if(e.output){
          const {id,truck,returning,active}=frame.delivery;
          if(!returning)served++;
          if(frame.delivery.served!==served||active.stops[active.covered]!==id||
            returning&&active.left!==0||!returning&&!frame.status.get(id).done||
            frame.paths.slice(0,truck-1).some(p=>p.left!==0))throw Error(key+' map progress');
        }
      }
      return {fields,routes,matched,cost,original,checks,count:events.length,stops:[...new Set(events.map(e=>e.line))]};
    };
  });
  const runs=[],errors=[],stats={},coverage={tsp:new Set(),cvrp:new Set()};
  let checked=0,unchanged=0,candidates=0,frames=0,scoredFrames=0;
  const digest=createHash('sha256');
  for(const [key,ref] of Object.entries(oracle)){
    const [task,name,mode,seed]=key.split(':');
    const {fields,routes,matched,cost,original,checks,count,stops}=await page.evaluate(k=>window.check(k),key);
    const actual=JSON.stringify({fields,routes});
    const same=actual===JSON.stringify(ref);
    digest.update(key+actual+'\n');
    if(!same||!matched)errors.push({key,same,matched,cost,original:original.cost,fields,expected:ref.fields});
    if(same)checked++;
    if(matched)unchanged++;
    candidates+=fields.at(-1);frames+=count;scoredFrames+=checks;
    const rec=stats[task+' '+mode]??={runs:0,optima:0};
    rec.runs++;if(cost===original.optimum)rec.optima++;
    for(const n of stops)coverage[task].add(n);
    runs.push([key,cost,original.cost,original.optimum,fields.at(-1),count]);
    if(runs.length%50===0||runs.length===525)console.log(runs.length,'checks',errors.length,'differences');
  }
  const report={
    revision,pins,host:process.platform+' '+process.arch,
    nativeCompiler:execFileSync(process.env.CXX||'clang++',['--version'],{encoding:'utf8'}).split('\n')[0],
    wasiSdk:(await readFile(resolve(process.env.WASI_SDK_PATH,'VERSION'),'utf8')).trim().split('\n')[0],
    chrome:browser.version(),total:runs.length,feasible:runs.length,candidates,stats,frames,scoredFrames,
    checks:['all nodes visited once','fleet size','capacity','integer edge cost including return','candidate budget','every final route and all counters vs native','all original CSV fields except CPU time','emitted customer order','ordered trace budgets','monotone best costs','unique plotted stops','all map incumbents and outputs','stop order and truck loads on map','line explanations'],
    exactNativePathsAndFields:checked,exactPublishedCostAndCounters:unchanged,
    routeDigest:digest.digest('hex'),traceLines:Object.fromEntries(Object.entries(coverage).map(([k,v])=>[k,[...v].sort((x,y)=>x-y)])),
    errors,format:'task:name:mode:seed, browser cost, reported cost, optimum, candidate count, trace length',runs
  };
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify(report)+'\n');
  console.log(stats,report.traceLines,checked,unchanged,candidates,errors.slice(0,2));
  if(errors.length)throw Error('Check verified.json');
}finally{await browser.close()}
