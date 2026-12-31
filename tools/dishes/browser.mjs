// Test the exact production worker and network path. No route interception,
// browser profile, action fixture, state fixture or service worker.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [origin,folder]=process.argv.slice(2);
if(!origin||!folder)throw Error('Pass a loopback docs/ origin and a private output directory.');
const base=new URL(origin);
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname));
fs.mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.goto(new URL('lab/dishes/sources.json',base).href);
  const samples=[];
  await page.exposeFunction('metric',m=>{samples.push(m)});
  await page.exposeFunction('statusLine',s=>console.log(s));
  const report=await page.evaluate(async()=>{
    const w=new Worker('./worker.js',{type:'module'});
    const modes=['both','left','right','raised'];
    const anchors=[0,1,481,482,771,864,1201,1598,5342,10000,14301,16081,19143,22008];
    return await new Promise((resolve,reject)=>{
      const report={};
      const fail=e=>{w.terminate();reject(Error(e))};
      w.onerror=e=>fail(e.message);
      let runId=0,stage=-3,stops=[],seen=new Set();
      const advance=(steps,line=false)=>w.postMessage({type:'next',runId,steps,line});
      w.onmessage=async({data:msg})=>{
        try{
          if(msg.type==='error')return fail(msg.why);
          if(msg.type==='ready'){
            const m=msg.scene;
            if(m.nq!==258||m.nu!==69||m.nv!==231||m.dt!==1/1800||m.nmocap||m.neq||m.nplugin)throw Error('model');
            report.model={nq:m.nq,nu:m.nu,nv:m.nv,bodies:m.nbody,meshes:m.nmesh,dt:m.dt};
            report.python=msg.info.versions;
            report.commit=msg.info.commit;
          }
          if(msg.type!=='frame')return;
          const {data:f,pose,joints,updates}=msg;
          if(msg.runId!==runId||f.mode!==modes[runId])throw Error('condition');
          if(pose.q.some(x=>!Number.isFinite(x))||updates.some(([j,b])=>j<0||b.length!==141**2))throw Error('pose/film');
          if(f.stage!==stage){
            stage=f.stage;
            await statusLine([f.mode,f.stage,f.n,Math.round(performance.now()/100)/10]);
          }
          if(runId===0&&anchors.includes(f.n)&&!seen.has(f.n)){
            if(f.n&&joints.length!==12*69)throw Error('missing motor readout');
            seen.add(f.n);
            await metric({n:f.n,q:Array.from(pose.q),motors:f.n?Array.from(joints.slice(11*69)):null});
          }
          // Stop after every executed source line in a tick with and without
          // load feedback. Neither inserts nor omits a physics update.
          if(!f.done&&f.phase==='step'&&[0,482].includes(f.tick)){
            const last=f.lines.at(-1);
            if(last!==147&&f.n!==f.tick+Number(last>=142))throw Error('line-clock mismatch');
            if(last!==147)stops.push([f.tick,f.n,last]);
          }
          if(f.done){
            const rear=f.ledger.filter(x=>x.rear).length;
            const result={steps:f.n,sha256:f.sha256,branches:f.counts,manual:stops};
            if(!runId){
              if(seen.size!==anchors.length||f.n!==22008)throw Error('missing checkpoints');
              if(!stops.some(a=>a[2]===146)||!stops.some(a=>a[2]===128))throw Error('no pressure/PD stops');
              Object.assign(result,{rear,rows:f.ledger});
            }else{
              if(f.n!==1201)throw Error('counterfactual clock');
              result.control=f.control;
            }
            report[modes[runId]]=result;
            if(++runId===modes.length){w.terminate();resolve(report);return}
            stage=-3;stops=[];
            w.postMessage({type:'reset',runId,mode:modes[runId]});return;
          }
          const last=f.lines.at(-1);
          const pending=f.phase==='step'&&[0,482].includes(f.tick)&&last!==147&&
             !(last===143&&!f.tests[143])&&last!==146;
          if(pending||[0,482].includes(f.n)){
            advance(1,true);return;
          }
          const next=anchors.find(x=>x>f.n)||f.total;
          advance(Math.min(next-f.n,192));
        }catch(e){fail(e.message)}
      };
      w.postMessage({type:'boot',runId,mode:modes[runId]});
    });
  });
  report.chrome=browser.version();
  fs.writeFileSync(path.join(folder,'browser.json'),JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(folder,'checkpoints.json'),JSON.stringify(samples));
  console.log('Steps',report.both.steps,'rear',report.both.rear);
}finally{await browser.close()}
