// Run the real module in Chrome, keeping all complete pose data local.
// Example: HP_BROWSER=chrome node tools/r1/check.mjs /tmp/r1 http://127.0.0.1:4292/
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,url='http://127.0.0.1:4292/']=process.argv.slice(2);
if(!dir)throw new Error('Provide native.py output directory');
const local=file=>path.join(dir,file);
const published={48:[12.30,4.1],50:[12.90,3.2],54:[12.92,3.5],81:[22.90,3.6]};
const native=JSON.parse(fs.readFileSync(local('native.json'),'utf8'));
const chrome=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
const rows={};
const unpack=buffer=>new Float64Array(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
  const page=await chrome.newPage();
  // A same-origin plain text page avoids starting another demo in the test.
  await page.goto(new URL('lab/vendor/three-LICENSE.txt',url).href);
  for(const n of [48,50,54,81]){
    const job=await page.evaluate(async({url,n})=>{
      const {load}=await import(url+'lab/r1/index.js');
      const {Runner}=await import(url+'lab/runner.js');
      const task=await load({options:{dance:n}}),runner=new Runner(task);
      const {mj,model,data}=task,screen=new mj.MjData(model);
      const render=()=>{
        screen.qpos.set(data.qpos);screen.time=data.time;
        mj.mj_fwdPosition(model,screen);task.renderExtras(screen);
        return task.detail().r1;
      };
      // Suspend inside C++, reset, then start again. A reset cannot resume
      // stale control state or carry the first packet over to the new run.
      for(let k=0;k<5;k++)runner.step();
      if(runner.event.line!==4||render().applied!==0)throw Error('Initial packet');
      runner.reset();
      const poses=[],target=[],visits=task.lines.map(()=>0),calls={},sites=new Set();
      const ensure=(ok,message)=>{if(!ok)throw Error(message)};
      let ticks=0,seen=0,height=Infinity,peak=0,last=0,rendered=0;
      while(!runner.done){
        ensure(ticks++ < 160000,'Unexpected length');
        if(!runner.next())continue;
        const line=runner.event.line,s=runner.ops.at(-1),steps=Math.round(data.time*500);
        visits[line]++;
        ensure(s.line===line&&s.value.length&&!/NaN|undefined/.test(s.value),'Missing trace value');
        const paths=(s.calls||[]).map(c=>c.path);
        for(const p of s.calls||[])calls[p.path]=(calls[p.path]||0)+p.n;
        if(line>=3&&line<=14)ensure(steps%2===0,'Unexpected control phase');
        if(line===12){
          ensure(steps%20===0&&paths.some(v=>v.endsWith('Planner.optimize')),'Planner scheduling');
          ensure(!paths.some(v=>v.endsWith('Worker.await_plan')),'Ran past a suspension');
        }
        if(line===13)ensure(paths.some(v=>v.endsWith('Worker.await_plan')),'No delay');
        if(line===15){
          ensure(steps===seen++*10,'Sample rate');
          poses.push(...data.qpos);
          target.push(...task.scorePose());
        }
        if(line===17){
          ensure(steps===last+1&&paths.includes('tick › mj_step'),'Missing integration');
          last=steps;height=Math.min(height,data.qpos[2]);
          peak=Math.max(peak,...data.ctrl.map(Math.abs));
          if(steps%17===0){
            const d=render();rendered++;
            ensure(d.target.length===3*model.nbody&&d.rot.length===9*model.nbody,'View dimensions');
            ensure([...d.rot,...d.target].every(Number.isFinite),'Invalid target');
          }
        }else ensure(last===steps,'Physics ran early');
        sites.add(line);
      }
      const dataEnd=render();
      ensure(visits[17]===last&&last===2*visits[14]&&visits[12]===dataEnd.submitted,'Tick counts');
      ensure(dataEnd.reason==='end'&&dataEnd.samples===seen&&sites.size===18,'Incomplete run');
      const result={poses,target,summary:{
        samples:seen,seconds:seen/50,stopSimulationTime:dataEnd.time,meanJointErrorDeg:dataEnd.mean,
        exit:dataEnd.reason,physicsSteps:last,controlSteps:visits[14],plans:dataEnd.submitted,
        plansApplied:dataEnd.applied,minPelvisHeightM:height,maxTorqueNm:peak,
        measuredCalls:calls,stops:visits.reduce((a,b)=>a+b,0),visits,renderedSnapshots:rendered
      }};
      screen.delete();task.close();return result;
    },{url,n});
    const pose=unpack(fs.readFileSync(local('pose'+n+'.f64')));
    const target=unpack(fs.readFileSync(local('target'+n+'.f64')));
    assert.equal(sha(Buffer.from(pose.buffer)),native[n].poseSHA256);
    const {summary}=job;
    const frames=Math.min(summary.samples,native[n].samples);
    let maxTarget=0,sum=0,worst=0,total=0;
    assert.equal(job.target.length,31*summary.samples);
    for(let i=0;i<job.poses.length;i++){
      if(i<frames*31)maxTarget=Math.max(maxTarget,Math.abs(target[i]-job.target[i]));
      if(i%31<7)continue;
      total+=Math.abs(job.poses[i]-job.target[i]);
      if(i>=frames*31)continue;
      const abs=Math.abs(pose[i]-job.poses[i])*180/Math.PI;
      sum+=abs;worst=Math.max(worst,abs);
    }
    const recomputed=total*180/Math.PI/(24*summary.samples);
    assert.ok(Math.abs(recomputed-summary.meanJointErrorDeg)<1e-10);
    assert.ok(maxTarget<1e-12);
    assert.ok(Math.abs(summary.meanJointErrorDeg-native[n].meanJointErrorDeg)<.1);
    assert.ok(Math.abs(summary.seconds-published[n][0])<.1);
    rows[n]={published:{seconds:published[n][0],meanJointErrorDeg:published[n][1]},native:native[n],
      browser:{...summary,poseSHA256:sha(Buffer.from(new Float64Array(job.poses).buffer))},
      common:{frames,maxReferenceDifference:maxTarget,meanAbsoluteJointDifferenceDeg:sum/(frames*24),maxAbsoluteJointDifferenceDeg:worst}};
    console.log(n,summary.samples,summary.seconds,summary.meanJointErrorDeg,summary.stops,rows[n].common);
  }
  fs.writeFileSync(local('results.json'),JSON.stringify({
    upstream:'c419088d525d664a3a7426128deb498cd56528f8',mujoco:'3.16.0',chrome:chrome.version(),
    platform:process.platform,arch:process.arch,dances:rows
  },null,2)+'\n');
}finally{await chrome.close()}
