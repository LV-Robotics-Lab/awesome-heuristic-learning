// Exercise the gallery worker itself. Compare the pen mesh center in every
// displayed frame to the qpos published by the world owning its current line.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,upstream]=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!upstream)
  throw Error('node worker.mjs http://127.0.0.1:8000/ /path/to/365b.py');
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-first-run','--disable-background-networking']});
try{
  const page=await browser.newPage();
  const file=readFileSync(upstream);
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base+'worker-check.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Gallery worker</title>'});
    if(url===base+'media/sources/365b.py.txt')return r.fulfill({contentType:'text/plain',body:file});
    return url.startsWith(base)?r.continue():r.abort();
  });
  await page.goto(base+'worker-check.html');
  const result=await page.evaluate(async ()=>{
    const w=new Worker('./lab/worker.js',{type:'module'});
    const send=data=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Worker stalled at '+data.action)),60000);
      w.onmessage=({data:r})=>{clearTimeout(timer);r.error?reject(Error(r.error)):resolve(r)};
      w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
      w.postMessage(data);
    });
    function check(pass,msg){if(!pass)throw Error(msg)}
    const seed=845241,declared={
      loop:61,shift:64,palm:21,inverse:24,center:30,height:65,hold:68,scale:73,
      offset:83,cases:87,candidate:91,guess:43,cmd:48,step:51,low:52,sum:55,
      short:57,miss:95,prune:96,best:99,perfect:100,select:104,return:105
    };
    const counts={},paths={},frozen={};
    let at,frames=0,maxCenterDelta=0,forecasts=0,scored=0,reading;
    async function frame(action,extra={}){
      const r=await send({action,id:'pen',zh:false,options:{grip:'rehearse'},seed,...extra});
      const v=r.rehearsal,key=v.key||'reset';
      if(action==='start'){
        check(r.shapes.some(g=>g.i===48),'Pen mesh absent');
        at=3*r.camera.falling;
        check(at===144,'Unexpected pen geometry');
        frozen.position=v.position;
      }
      const cur=r.pos.subarray(at,at+3);
      check(cur.length===3&&cur.every((x,i)=>x===Math.fround(v.position[i])),'Pose mismatch on '+key);
      maxCenterDelta=Math.max(maxCenterDelta,...cur.map((x,i)=>Math.abs(x-v.position[i])));
      if(v.preview)forecasts++;
      else if(v.substep)scored++;
      if(!v.preview&&!v.substep){
        check(v.position.every((x,i)=>x===frozen.position[i]),'Scored release moved before play returned');
      }
      frames++;
      if(key==='reset'){
        check(!v.observations&&!r.observation&&!v.substep&&!v.tests.length&&r.line<0,'Stale reset');
        return r;
      }
      const op=r.trace.ops.at(-1);
      counts[key]=(counts[key]||0)+1;
      (paths[key]??=new Set()).add(op.owner);
      check(op.line===r.line&&op.value===r.values[r.line],'Trace desynchronized at '+key);
      check(v.line===(declared[key]||0),'Incorrect Python line for '+key);
      if(v.line)check(op.value.startsWith('L'+v.line+' · '),'Mismatched label at '+key);
      if(!reading)reading=JSON.stringify(r.observation);
      check(v.observations===1&&reading===JSON.stringify(r.observation),'Sensor reading changed');
      if(key==='step'){
        check(v.preview&&op.owner.endsWith(' › play › choose › test'),'Solver step outside forecast');
        check(op.calls.some(c=>c.path===op.owner+' › mj_step'&&c.n===4),'Forecast calls missing');
        check(r.time===(.02*v.frame).toFixed(3)+' s','Mismatched trial clock');
      }
      if(key==='advance'){
        check(!v.preview&&op.calls.some(c=>c.path.endsWith(' › advance › mj_step')&&c.n===1),'Missing scored step');
      }
      if(!v.preview)check(r.time===(.005*v.substep).toFixed(3)+' s','Mismatched scorer clock');
      return r;
    }
    try{
      let row=await frame('start');
      // Stop in the middle of a real trial, then restart and walk it by line.
      for(let j=0;j<100&&row.rehearsal.key!=='step';j++)row=await frame('step');
      check(row.rehearsal.key==='step','No trial entered');
      await frame('reset');
      for(let i=0;i<5000;i++){
        row=await frame('step');
        if(row.rehearsal.key==='return')break;
      }
      check(row.rehearsal.key==='return'&&row.rehearsal.choice===2&&row.rehearsal.count===21,'Incorrect choice');
      for(let i=0;i<20;i++)row=await frame('step');
      for(let i=0;i<20;i++)row=await frame('advance',{seconds:.05,mode:'1'});
      check(row.rehearsal.substep>190,'Playback did not advance');
      const before=row.rehearsal.substep;
      row=await frame('checkpoint');
      check(!row.rehearsal.substep&&row.rehearsal.choice===2,'Jump did not reset scored hand');
      row=await frame('finish');
      check(row.done&&row.rehearsal.substep===12000&&row.rehearsal.score.passed,'Final score mismatch');
      return {seed,frames,forecasts,scored,maxCenterDelta,substepBeforeJump:before,
        counts,paths:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,[...v]])),
        choice:row.rehearsal.choice,tests:row.rehearsal.count,score:row.rehearsal.score};
    }finally{w.terminate()}
  });
  console.log(JSON.stringify({chrome:browser.version(),...result},null,2));
}finally{await browser.close()}
