// Find the first bitwise numerical difference inside one scored run.
// Reference arrays are read only after each independent browser solver step.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,project,which='845246',kind='ours']=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!project)
  throw Error('node drift.mjs http://127.0.0.1:8000/ /path/to/PenRehearsal [seed] [ours|base]');
const dir=mkdtempSync(join(tmpdir(),'pen-check-'));
let data,native;
try{
  const tmp=join(dir,'readings.f64');
  const script=fileURLToPath(new URL('./drift.py',import.meta.url));
  native=JSON.parse(execFileSync(process.env.PYTHON||'python3',[script,project,which,kind,tmp],{encoding:'utf8'}));
  data=readFileSync(tmp);
}finally{rmSync(dir,{recursive:true,force:true})}
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--no-first-run']});
try{
  const page=await browser.newPage();
  const file=readFileSync(join(project,'upstream/365b.py'));
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base+'drift.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Physics audit</title>'});
    if(url===base+'media/sources/365b.py.txt')return r.fulfill({contentType:'text/plain',body:file});
    if(url===base+'comparison.f64')return r.fulfill({contentType:'application/octet-stream',body:data});
    return url.startsWith(base)?r.continue():r.abort();
  });
  await page.goto(base+'drift.html');
  const result=await page.evaluate(async ([seed,variant])=>{
    const {load}=await import('./lab/pen/rehearsal/index.js');
    const {Runner}=await import('./lab/runner.js');
    const {plant}=await import('./lab/pen/inputs.js?v=dex');
    const grip=variant==='ours'?'rehearse':'rehearse-base';
    const task=await load({signal:new AbortController().signal,options:{grip}});
    const runner=new Runner(task);
    runner.reset(seed);
    const view=task.audit().state,first={},peaks={},centers={};
    // Run the full decision first. The scorer is still at 0 s when it returns.
    while(!runner.done&&view.key!=='return')runner.step();
    const choice=view.choice,phase=view.phase;
    const original=new Float64Array(await (await fetch('./comparison.f64')).arrayBuffer());
    const d=task.data,m=task.model;
    let step=0;
    function check(name,values,offset,n,skip=1){
      const j=(step-1)*129+offset;
      for(let i=0;i<n;i++){
        const cpu=original[j+i],web=values[skip*i];
        if(cpu===web)continue;
        const delta=Math.abs(cpu-web);
        if(!first[name]){
          first[name]={step,i,cpu,web,delta};
          if(name==='friction'){
            const v=step===1?0:original[(step-2)*129+73+i];
            const a=-((v/plant.speed)**2);
            const baseline=plant.kinetic[i],span=plant.span[i];
            first[name].previousCpuVelocity=v;
            first[name].withWebDecayOnCpuVelocity=baseline+span*task.mj.decay(a);
            first[name].withMathExpOnCpuVelocity=baseline+span*Math.exp(a);
          }
        }
        if(delta>(peaks[name]?.delta??-1))peaks[name]={step,i,delta};
      }
    }
    while(!runner.done){
      if(!runner.next()||view.key!=='advance')continue;
      step++;
      check('target',d.ctrl,0,22,2);
      check('friction',m.dof_frictionloss,22,22);
      check('qpos',d.qpos,44,29);
      check('qvel',d.qvel,73,28);
      check('qacc',d.qacc,101,28);
      if(step%2000===0){
        const i=(step-1)*129+44+22;
        centers[step]=Math.hypot(...Array.from(d.qpos.subarray(22,25),(q,j)=>q-original[i+j]));
      }
    }
    if(step!==12000||first.target)throw Error('Unexpected steps or different control sequence');
    const score=task.audit().score;
    task.destroy();
    return {seed,variant,choice,phase,step,first,peaks,centers,score};
  },[Number(which),kind]);
  console.log(JSON.stringify({chrome:browser.version(),native,...result},null,2));
}finally{await browser.close()}
