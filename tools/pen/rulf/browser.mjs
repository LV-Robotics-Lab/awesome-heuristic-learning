// Compare with the original offline runner. Reference files never enter the page.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual as equal} from 'node:util';
const [site,root,folder,output,backend='auto']=process.argv.slice(2);
const origin=new URL(site).origin;
assert(['localhost','127.0.0.1'].includes(new URL(site).hostname));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const native=['v2','v1'].map(k=>read(join(folder,'native-'+k+'.json')));
const controls=read(join(folder,'commands.json'));
const published=read(join(root,'experiments','acceptance.json')).comparison;
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer','--disable-background-networking','--disable-extensions','--disable-sync','--renderer-process-limit=1','--num-raster-threads=1']});
const cases=[];
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const home=new URL('rulf-test.html',site);
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.href===home.href)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Rulf</title>'});
    if(u.pathname.endsWith('/media/sources/365b.py.txt'))
      return route.fulfill({contentType:'text/plain',body:readFileSync(join(folder,'365b.py'))});
    return route.continue();
  });
  await page.goto(home.href);
  const env=await page.evaluate(async backend=>{
    const [{create},{controller},{setting},{simulation},{Runner}]=await Promise.all([
      import('./lab/pen/rulf/engine.js'),import('./lab/pen/rulf/source.js'),import('./lab/pen/rulf/options.js'),
      import('./lab/pen/rulf/index.js'),import('./lab/runner.js')]);
    const {signal}=new AbortController();
    const api=await controller(signal);
    let world,thick;
    globalThis.test=async (grip,seed)=>{
      const cfg=setting(grip);
      if(!world||cfg.wide!==thick){
        world?.destroy();thick=cfg.wide;
        world=await create(thick,signal,backend!=='scalar');
      }
      const sim=simulation(cfg,world,api,en=>en);
      const runner=new Runner(sim);
      runner.reset(seed);
      const commands=new Float64Array(3000*44);
      const path=new Float64Array(12001*29),ctrl=sim.data.ctrl.slice(),visited=new Set();
      path.set(sim.data.qpos);
      let step=0,writes=0,ops=0,last=null,stopped=null,gripAt=0;
      while(!runner.done){
        if(!runner.next())continue;
        const state=sim.detail().rulf;
        ops++;
        if(state.action==='step'){
          step++;
          path.set(sim.data.qpos,29*step);
        }else for(let i=0;i<29;i++)if(path[29*step+i]!==sim.data.qpos[i])throw Error('Moved before stepping');
        if(state.action==='write'){
          ctrl.set(sim.data.ctrl);commands.set(ctrl,writes*44);writes++;
        }else for(let j=0;j<44;j++)if(ctrl[j]!==sim.data.ctrl[j])throw Error('Changed targets before write');
        if(step!==state.step||Math.abs(sim.data.time-step*.005)>1e-8)throw Error('Inconsistent clock');
        if(state.score&&step!==12000)throw Error('Early outcome');
        for(const c of runner.ops.at(-1).calls||[])if(c.path!==last){last=c.path;visited.add(last)}
        if(!stopped&&sim.checkpoint())stopped={step,action:state.action};
        if(state.action==='switch')gripAt=step;
      }
      const r=sim.detail().rulf;
      if(step!==12000||writes!==3000||world.live.steps()!==step||world.live.writes()!==writes||
         ![...visited].some(p=>p.endsWith('mj_step')))throw Error('Incomplete execution');
      const commandHash=new Uint8Array(await crypto.subtle.digest('SHA-256',commands.buffer)).toHex();
      return {report:sim.audit(),commandHash,backend:world.backend,stopped,gripAt,ops,step,writes,
        preview:world.branch.steps(),singles:r.singles,combinations:r.tested,eligible:r.eligible,
        paths:visited.size,eye:r.eye,raw:new Uint8Array(path.buffer).toBase64()};
    };
    return api.versions;
  },backend);

  for(const scene of ['standard','thick'])for(const pair of ['0304','0049','0000'])for(const version of ['base','v2','v1']){
    const find=x=>x.scene===scene&&x.pair===pair;
    const trial=native[version==='v1'?1:0].runs.find(find);
    const publishedRun=published.simulations.find(find);
    assert.equal(publishedRun.trajectory_sha256,trial.final.history);
    const grip='rulf'+(scene==='thick'?'-wide':'')+(version==='v2'?'':'-'+version);
    const {report,raw,eye,...meta}=await page.evaluate(([g,s])=>globalThis.test(g,s),[grip,trial.seed]);
    const key=version==='base'?'base':'final';
    const expected=trial[key],actual=report.stats;
    const npy=readFileSync(join(folder,'traces','v2-'+scene+'-'+pair+'-'+key+'.npy'));
    const ref=npy.subarray(-12001*29*8);
    const got=Buffer.from(raw,'base64');
    assert.equal(ref.length,got.length);
    assert.equal(digest(ref),expected.history);
    assert.equal(digest(got),actual.history);
    let firstDifference=null,identical=0,maxHand=0,maxCenter=0,maxAxisAngle=0;
    function axis(x,k){
      const [w,a,b,c]=[0,1,2,3].map(j=>x.readDoubleLE(8*(k*29+25+j)));
      return [1-2*(b*b+c*c),2*(a*b+w*c),2*(a*c-w*b)];
    }
    for(let step=0;step<=12000;step++){
      let exact=true,center2=0;
      for(let j=0;j<29;j++){
        const index=(step*29+j)*8;
        const diff=Math.abs(got.readDoubleLE(index)-ref.readDoubleLE(index));
        if(diff!==0)exact=false;
        if(j<22)maxHand=Math.max(maxHand,diff);
        else if(j<25)center2+=diff*diff;
      }
      if(exact)identical++;
      else {
        if(firstDifference==null)firstDifference=step;
        maxCenter=Math.max(maxCenter,Math.sqrt(center2));
        const a=axis(got,step),b=axis(ref,step);
        const chord=Math.hypot(...a.map((v,j)=>v-b[j]));
        maxAxisAngle=Math.max(maxAxisAngle,2*Math.asin(Math.min(1,chord/2)));
      }
    }
    const clear=rows=>rows.map(({state,...r})=>r);
    const same={
      release:equal(eye,trial.eye),commands:controls[[scene,pair,version].join('-')]===meta.commandHash,
      initial:equal(report.first,trial.base.checks[0]),
      checks:equal(clear(actual.checks),clear(expected.checks)),
      transitions:equal(actual.actions,expected.actions),
      touch:actual.touch===expected.touch,floor:actual.floor===expected.floor,
      pass:actual.passed===expected.passed,sustained:actual.sustain.sustained===expected.sustain.sustained,
      forecastCount:meta.preview===(version==='base'?expected.forecast_steps:trial.logical_steps_plus_uncached),
      relay:version==='base'?report.relay===null:equal(report.relay?.packet,trial.relay?.packet)&&equal(report.relay?.answer,trial.relay?.answer),
      leafReports:version==='base'?report.reports.length===0:equal(report.reports,trial.relay_calls),
      turns5:expected.turns.toFixed(5)===actual.turns.toFixed(5)
    };
    const row={pair,scene,version,seed:trial.seed,...meta,same,
      allCheckHashes:equal(actual.checks,expected.checks),
      allRelayHashes:version==='base'?null:equal(report.relay,trial.relay),
      pairedMotion:actual.history===expected.history,firstDifference,identical,maxHand,maxCenter,maxAxisAngle,
      passed:actual.passed,actions:actual.actions,floor:actual.floor,contact:actual.touch,
      nativeTurns:expected.turns,chromeTurns:actual.turns,turnDifference:Math.abs(actual.turns-expected.turns),
      chromeHistory:actual.history,nativeHistory:expected.history};
    console.log(scene,pair,version,actual.passed,actual.turns.toFixed(7),meta.preview,firstDifference,maxCenter.toExponential(3),Object.keys(same).filter(k=>!same[k]));
    cases.push(row);
  }
  const max=k=>Math.max(...cases.map(c=>c[k])),count=k=>cases.filter(c=>c[k]).length,sum=k=>cases.reduce((a,c)=>a+c[k],0);
  const summary={cases:cases.length,liveSteps:sum('step'),previewSteps:sum('preview'),writes:sum('writes'),
    maxTurnDifference:max('turnDifference'),maxJointDifference:max('maxHand'),maxCenterMeters:max('maxCenter'),maxAxisRadians:max('maxAxisAngle'),
    equalMotionHashes:count('pairedMotion'),
    matches:Object.fromEntries(Object.keys(cases[0].same).map(key=>[key,cases.filter(c=>c.same[key]).length]))};
  console.log(summary);
  assert.equal(summary.cases,18);
  for(const [key,n] of Object.entries(summary.matches)){
    if(!['checks','turns5'].includes(key))assert.equal(n,18,key);
  }
  assert(summary.maxTurnDifference<.005);
  writeFileSync(output,JSON.stringify({revision:'913911375e136894e7c7ccc2053d78e709ed642b',native:native[0].environment,
    chrome:browser.version(),pythonAndNumpy:env,release:native[0].release_sha256,summary,cases},null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
