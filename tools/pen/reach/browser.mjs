// Run actual WASM physics through the gallery Runner. Only selectors reach Chrome.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const [site,upstream,folder,output]=process.argv.slice(2);
const root=new URL(site);
assert(['localhost','127.0.0.1'].includes(root.hostname));
const native=JSON.parse(readFileSync(join(folder,'native.json')));
const controls=JSON.parse(readFileSync(join(folder,'controls.json')));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer',
  '--disable-background-networking','--disable-extensions','--disable-sync','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const target=new URL('reach-test.html',root);
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==root.origin)return r.abort();
    if(u.href===target.href)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Pen physics</title>'});
    if(/\/media\/sources\/(1000b|365b)\.py\.txt$/.test(u.pathname))
      return r.fulfill({contentType:'text/plain',body:readFileSync(join(upstream,u.pathname.split('/').at(-1).slice(0,-4)))});
    return r.continue();
  });
  await page.goto(target.href);
  const environment=await page.evaluate(async()=>{
    const [runtime,lib,common,mj,{Runner}]=await Promise.all([import('./lab/pen/reach/source.js'),
      import('./lab/pen/reach/index.js'),import('./lab/pen/index.js?v=traffic1'),
      import('./lab/vendor/mj315/index.js?v=contacts'),import('./lab/runner.js')]);
    const {signal}=new AbortController();
    const [python,lookup]=await Promise.all([runtime.controller(signal),runtime.releases(signal)]);
    const [before,after]=await Promise.all(['reach-base','reach'].map(key=>python.open(runtime.plan(key))));
    let backend,sim;
    globalThis.run=async(grip,seed)=>{
      if(backend!==grip){
        sim?.destroy();
        const cfg=runtime.plan(grip);
        const world=mj.world(await mj.solver(signal),await common.sceneBytes(signal,cfg.wide));
        sim=lib.simulation(world,cfg,cfg.name==='365b'?before:after,lookup,(en,cn)=>en);
        backend=grip;
      }
      const runner=new Runner(sim);
      runner.reset(seed);
      const q=sim.data.qpos.slice(),c=sim.data.ctrl.slice();
      const tags=new Set(),paths=new Set();
      let writes=0,physics=0,readings=0,ops=0,scored=0,touch=null;
      const same=(a,b,line)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error('State mutation '+line)};
      while(!runner.done){
        if(!runner.next())continue;
        ops++;
        const {line}=runner.event,text=sim.lines[line];
        const motion=text.startsWith('friction('),set=text.startsWith('d.ctrl');
        if(motion){physics++;q.set(sim.data.qpos)}
        else same(q,sim.data.qpos,text);
        if(set){writes++;c.set(sim.data.ctrl)}
        else same(c,sim.data.ctrl,text);
        if(line===0)readings++;
        if(text.startsWith('passed ='))scored++;
        if(Math.abs(physics*.005-sim.data.time)>1e-8)throw Error('Physics clock');
        for(const entry of runner.ops.at(-1)?.calls||[])paths.add(entry.path);
        if(ops<18||sim.checkpoint()&&touch===null){
          const s=sim.detail().reach;
          if(s.line)tags.add(s.line);
          if(s.score)throw Error('Early score');
          if(sim.checkpoint())touch=s.step;
        }
      }
      const value=sim.detail().reach;
      if(readings!==1||writes!==3000||physics!==12000||scored!==1||value.score.warning||
        value.touch!==touch||value.seed!==seed)throw Error('Incomplete trace '+JSON.stringify({readings,writes,physics,scored,touch,seed}));
      if(!paths.has('tick › advance › mj_step')||!paths.has('tick › play › int'))throw Error('Missing calls');
      if(grip.endsWith('-base')?tags.size!==1:!paths.has('tick › play › sum'))throw Error('Missing program branch');
      return {...value.score,touch,ops,writes,paths:[...paths],lines:[...tags],fused:sim.mj.accelerated};
    };
    return {python:python.version,chrome:navigator.userAgent.match(/Chrome\/([0-9.]+)/)?.[1]};
  });
  const rows=[],paths={};
  for(const trial of native.rows){
    const grip='reach'+(trial.mm==='17.6'?'-wide':'')+(trial.program==='365b'?'-base':'');
    const {paths:seen,...chrome}=await page.evaluate(([g,s])=>globalThis.run(g,s),[grip,trial.seed]);
    paths[trial.program]=seen;
    const diff=Math.abs(chrome.turns-trial.native.turns);
    const matched=trial.native.passed===chrome.passed&&trial.published.passed===chrome.passed;
    console.log(trial.mm,trial.seed,trial.program,'fma',chrome.fused,'pass',chrome.passed,'t',chrome.seconds,
      'turns',chrome.turns.toFixed(6),'Δ',diff.toExponential(3),matched?'':'verdict mismatch');
    rows.push({...trial,chrome});
  }
  const match=(a,b,key,eps)=>rows.filter(r=>eps==null?r[a][key]===r[b][key]:Math.abs(r[a][key]-r[b][key])<=eps).length;
  const summary={
    n:rows.length,steps:rows.reduce((n,r)=>n+r.chrome.steps,0),writes:rows.reduce((n,r)=>n+r.chrome.writes,0),
    verdicts:match('native','chrome','passed'),floorOrEnd:match('native','chrome','seconds',1e-9),
    roundedTurns:rows.filter(r=>r.native.turns.toFixed(2)===r.chrome.turns.toFixed(2)).length,
    chromePublishedTurns:match('chrome','published','turns',5.01e-7),
    nativePublishedVerdicts:match('native','published','passed'),nativePublishedTimes:match('native','published','seconds',1e-9),
    nativePublishedTurns:match('native','published','turns',5.01e-7),
    maxTurnDifference:Math.max(...rows.map(r=>Math.abs(r.native.turns-r.chrome.turns)))
  };
  console.log(summary);
  writeFileSync(output,JSON.stringify({...native,environment:{...environment,chrome:browser.version()},controls,summary,paths,rows},null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
