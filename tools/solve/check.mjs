// Serial reproduction. npm Playwright is optional for --node-only.
// The harness serves code and inputs only. Read the reference JSON in the
// parent process after the worker finishes, then require every byte to match.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire,registerHooks} from 'node:module';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import manifest from '../../docs/lab/solve/manifest.js';

const lab=new URL('../../docs/lab/',import.meta.url);
const shared=process.env.SOLVE_SHARED?pathToFileURL(resolve(process.env.SOLVE_SHARED,'docs/lab')+sep):lab;
const reference=process.argv[2],mode=new Set(process.argv.slice(3));
if(!reference||[...mode].some(m=>!['--write','--node-only','--browser-only','--fallback-only'].includes(m)))
  throw Error('node tools/solve/check.mjs /path/to/experiments/cube [--write | --node-only | --browser-only | --fallback-only]');
if(mode.size>1)throw Error('Choose one mode');
const hash=b=>createHash('sha256').update(b).digest('hex');
const format=o=>JSON.stringify(o,null,2)+'\n';
const output=(name,content)=>writeFileSync(new URL(name,import.meta.url),content);
function progress(label){
  if(!label.startsWith('trial ')||Number(label.slice(6))%5===0)console.log(label);
}

async function node(){
  const previous=globalThis.fetch;
  const hook=registerHooks({resolve(specifier,context,next){
    if(shared!==lab&&specifier.startsWith('.')&&context.parentURL){
      const full=new URL(specifier,context.parentURL).href;
      if(full.startsWith(lab.href)&&!full.startsWith(lab.href+'solve/'))
        return next(full.replace(lab.href,shared.href),context);
    }
    return next(specifier,context);
  }});
  globalThis.fetch=async input=>{
    const url=new URL(String(input).replace(shared.href+'solve/',lab.href+'solve/'));
    if(!url.href.startsWith(lab.href+'solve/')&&url.pathname!==shared.pathname+'copula/piper.bin')
      throw Error('Unexpected local request '+url.href);
    return new Response(readFileSync(url));
  };
  try{
    const {exercise}=await import('./exercise.mjs');
    const data=await exercise(progress);
    return {data,version:process.version};
  }finally{globalThis.fetch=previous;hook.deregister()}
}

// Simulate a missing optional trig module only in the dedicated fallback test.
// Restore WebAssembly.validate immediately after module initialization.
const worker=fallback=>[
  'const validate=WebAssembly.validate;',
  fallback?'WebAssembly.validate=(b,...rest)=>b.byteLength===14920?false:validate(b,...rest);':'',
  "import('/tools/solve/exercise.mjs').then(({exercise})=>{",
  '  WebAssembly.validate=validate;',
  '  return exercise(progress=>postMessage({progress}));',
  '}).then(data=>postMessage({data}))',
  '  .catch(e=>postMessage({error:e.stack+" "+(e.cause?.stack||"")}));'
].join('\n');
const dependencies=new Set(['runner.js','calls.js','upstream.js','copula/starts.js',
  'copula/manifest.js','copula/seeds.js','copula/piper.bin']);
function serve(req,res,fallback){
  const path=new URL(req.url,'http://127.0.0.1/').pathname;
  const send=(type,body)=>{res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body)};
  if(path==='/')return send('text/html','<!doctype html><link rel="icon" href="data:,"><title>Solver check</title>');
  if(path==='/run.mjs')return send('text/javascript',worker(fallback));
  const tool=/^\/tools\/solve\/(exercise|alignment)\.mjs$/.test(path);
  const file=path.replace(/^\/docs\/lab\//,'');
  const local=/^solve\/(?:(original|vendor)\/)?[\w-]+\.(js|json|bin)$/.test(file);
  if(!tool&&!local&&!dependencies.has(file)){res.writeHead(404);return res.end()}
  try{
    const bytes=readFileSync(tool?new URL('./'+path.split('/').pop(),import.meta.url):new URL(file,local?lab:shared));
    send(path.endsWith('.bin')?'application/octet-stream':path.endsWith('.json')?'application/json':'text/javascript',bytes);
  }catch(e){res.writeHead(500);res.end(e.message)}
}
async function chrome(fallback=false){
  const {chromium}=createRequire(import.meta.url)('playwright');
  const server=createServer((req,res)=>serve(req,res,fallback));
  await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok));
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
      args:['--renderer-process-limit=1','--disable-background-networking','--num-raster-threads=1']});
    const page=await browser.newPage();
    page.on('console',line=>progress(line.text()));
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const data=await page.evaluate(()=>new Promise((ok,no)=>{
      const w=new Worker('/run.mjs',{type:'module'});
      w.onerror=e=>no(Error((e.message||'Module worker failed')+' '+e.filename+':'+e.lineno));
      w.onmessage=({data:m})=>{
        if(m.progress)return console.log(m.progress);
        w.terminate();
        if(m.error)no(Error(m.error));
        else ok(m.data);
      };
    }));
    return {data,version:browser.version()};
  }finally{
    await browser?.close();
    await new Promise(ok=>server.close(ok));
  }
}

const reports={};
for(const [name,run] of [['node',node],['browser',chrome]]){
  if(mode.has('--fallback-only')||mode.has(name==='node'?'--browser-only':'--node-only'))continue;
  console.log('Starting',name);
  const {data,version}=await run();
  assert.equal(data.mathMode,'v8');
  const hashes={};
  for(const category of ['trials','alignment']){
    const file=category+'.json',expected=readFileSync(join(reference,file));
    const digest=manifest.files['experiments/cube/'+file];
    assert.equal(hash(expected),digest,'Wrong pinned '+file);
    const computed=format(data[category]);
    assert.deepEqual(JSON.parse(computed),JSON.parse(expected),name+' '+file);
    assert.equal(hash(computed),digest,'Full byte mismatch '+file);
    hashes[file]=hash(computed);
    console.log(name,version,file,hashes[file],data[category].summary);
  }
  reports[name]={data,version,hashes};
}
let fallback;
if(!mode.size||mode.has('--write')||mode.has('--fallback-only')){
  console.log('Starting native browser math check');
  const {data,version}=await chrome(true);
  assert.equal(data.mathMode,'native');
  const pinned=file=>{
    const bytes=readFileSync(join(reference,file));
    assert.equal(hash(bytes),manifest.files['experiments/cube/'+file]);
    return JSON.parse(bytes);
  };
  const expected=pinned('trials.json');
  // Check every discrete and timing field without tolerance. Compare only the
  // initial yaw and continuous angular readings separately. No inputs change.
  const fixed=r=>({...r,start:r.start.slice(0,3),maxReleaseErrorDeg:null,
    turns:r.turns.map(({move,contact,time})=>({move,contact,time}))});
  assert.deepEqual(data.trials.rows.map(fixed),expected.rows.map(fixed),'Native changed decisions');
  const deltas=data.trials.rows.map((r,i)=>{
    const ref=expected.rows[i];
    const diff=k=>Math.max(0,...r.turns.map((e,j)=>Math.abs(e[k]-ref.turns[j][k])));
    return {startYawRad:Math.abs(r.start[3]-ref.start[3]),turnRad:diff('angle'),travelRad:diff('travel'),
      releaseDeg:Math.abs(r.maxReleaseErrorDeg-ref.maxReleaseErrorDeg)};
  });
  const peaks=Object.fromEntries(Object.keys(deltas[0]).map(key=>[key,Math.max(...deltas.map(d=>d[key]))]));
  const alignmentIdentical=hash(format(data.alignment))===hash(format(pinned('alignment.json')));
  fallback={version,mathMode:data.mathMode,identicalDiscreteAndTimingRows:expected.rows.length,
    fullyIdenticalRows:deltas.filter(row=>Object.values(row).every(x=>x===0)).length,
    peakAbsoluteDifferences:peaks,alignmentIdentical};
  console.log(fallback);
  if(mode.has('--write')){
    const csv=[
      'layout,reference_release_deg,native_release_deg,abs_release_delta_deg,abs_start_yaw_delta_rad,max_abs_turn_delta_rad,max_abs_travel_delta_rad',
      ...deltas.map((d,i)=>[i+1,expected.rows[i].maxReleaseErrorDeg,data.trials.rows[i].maxReleaseErrorDeg,
        d.releaseDeg,d.startYawRad,d.turnRad,d.travelRad].join(','))
    ].join('\n')+'\n';
    output('native-math.csv',csv);
  }
}
if(reports.node&&reports.browser){
  const {data}=reports.node;
  assert.deepEqual(data.stats,reports.browser.data.stats,'Different execution paths');
  const verification={
    repo:manifest.repo,commit:manifest.commit,engine:'mujoco-js 0.0.7 · MuJoCo 3.3.8',
    node:{version:reports.node.version,sha256:reports.node.hashes},
    browser:{version:reports.browser.version,sha256:reports.browser.hashes},
    trials:data.trials.summary,execution:data.stats,alignment:data.alignment.summary,fallback
  };
  const referenceRows=JSON.parse(readFileSync(join(reference,'trials.json'))).rows;
  const csv=[
    'layout,seed,depth,mode,fault,scramble,solution,completed,steps,seconds,settled_s,max_release_deg,faces,success,reason,node_matches,browser_matches',
    ...data.trials.rows.map((row,i)=>{
      const {seed,length,mode,fault,scramble,solution,completed,seconds,settled,maxReleaseErrorDeg,faces,success,reason}=row;
      const match=name=>JSON.stringify(referenceRows[i])===JSON.stringify(reports[name].data.trials.rows[i]);
      return [i+1,seed,length,mode,fault,scramble.join(' '),solution.join(' '),completed,Math.round(seconds/.002),
        seconds,settled,maxReleaseErrorDeg,faces,success,reason||'',match('node'),match('browser')].join(',');
    })
  ].join('\n')+'\n';
  // Write only after the full exact-equality checks, never from a partial run.
  if(mode.has('--write')){
    output('results.csv',csv);
    output('verification.json',format(verification));
  }
  console.log(verification.execution);
}
