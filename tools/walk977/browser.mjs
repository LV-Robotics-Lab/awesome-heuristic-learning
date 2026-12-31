// Run the browser driver against public inputs. Only model, shove, duration
// and measurement indices enter the browser. Native data stay in Node.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {context} from './context.mjs';

const [site,repo,folder,destination,...chosen]=process.argv.slice(2);
const {browser,page,origin,errors}=await context(site,repo);
const ref=JSON.parse(readFileSync(join(folder,'native.json')));
const maxError=(a,b)=>{
  assert.equal(a.length,b.length);
  const x=Math.max(0,...a.map((v,i)=>Math.abs(v-b[i])));
  assert(Number.isFinite(x));
  return x;
};
function compare(native,web,nv){
  // Post-step qpos and qvel, applied torques, current scored COM, contact
  // count, and the applied lateral force for each physics step.
  const nq=nv+1,nu=nv-6,width=nq+nv+nu+5;
  assert(native.byteLength%(width*8)===0&&web.byteLength%(width*8)===0);
  const ticks=Math.min(native.byteLength,web.byteLength)/(width*8);
  const base={'baseM':[0,3],'quat':[3,7],'jointRad':[7,nq],'vBase':[nq,nq+3],
    'angular':[nq+3,nq+6],'jointRate':[nq+6,nq+nv],'torqueNm':[nq+nv,width-5],'comM':[width-5,width-2]};
  const maximum=Object.fromEntries(Object.keys(base).map(k=>[k,0]));
  const first10ms={...maximum};
  let firstCm=null,firstNm=null,contactDiff=0,pushDiff=0,rms=0,exact=0;
  for(let k=0;k<ticks;k++){
    const at=k*width;
    for(const [key,[start,end]] of Object.entries(base)){
      for(let i=start;i<end;i++){
        const j=(at+i)*8;
        const delta=Math.abs(native.readDoubleLE(j)-web.readDoubleLE(j));
        if(!Number.isFinite(delta))throw Error('Non-finite value at '+k);
        if(!delta)exact++;
        maximum[key]=Math.max(maximum[key],delta);
        if(k<5)first10ms[key]=Math.max(first10ms[key],delta);
        if(key==='comM'){
          rms+=delta*delta;
          if(delta>.01&&firstCm===null)firstCm=k;
        }
        if(key==='torqueNm'&&delta>1&&firstNm===null)firstNm=k;
      }
    }
    const field=(at+width-2)*8;
    if(native.readDoubleLE(field)!==web.readDoubleLE(field))contactDiff++;
    if(Math.abs(native.readDoubleLE(field+8)-web.readDoubleLE(field+8))>1e-8)pushDiff++;
  }
  return {ticks,exact,first10ms,maximum,firstCm,firstNm,contactDiff,pushDiff,
    rmsComDistanceM:Math.sqrt(rms/ticks)};
}

try{
  await page.goto(origin+'/walk-test');
  const environment=await page.evaluate(async()=>{
    const {init}=await import('/lab/walk977/engine.js');
    const driver=await init(new AbortController().signal);
    function check(x,what){if(!x)throw Error(what)}
    globalThis.measured=async(config,look)=>{
      const init=await driver.start(config);
      const n=init.nv,width=3*n;
      const capture=new Float64Array((Math.ceil(config.seconds/.002)+3)*width);
      const wanted=new Set(look),metrics=[];
      let cursor=0,writes=0,solves=0,k=0,jac=0,contacts=0,drops=0,stroke=0,clipped=0;
      let sample,prior,center,body,packet,terminal,command,minZ=init.height;
      const phases=new Set(),paths=new Set(),events={};
      let ticks=0,callbacks=0,frames=0;
      driver.observe(d=>{
        capture.set(d.qpos,cursor);cursor+=d.qpos.length;
        capture.set(d.qvel,cursor);cursor+=d.qvel.length;
        capture.set(d.ctrl,cursor);cursor+=d.ctrl.length;
        capture.set(d.subtree_com.subarray(3,6),cursor);cursor+=3;
        capture[cursor++]=d.ncon;
        capture[cursor++]=d.xfrc_applied[7];
        callbacks++;
      });
      const max=x=>Math.max(...x.map(Math.abs));
      while(k<11000){
        packet=driver.next(25);
        for(const [op,items,calls,owner,pose] of packet.rows){
          phases.add(op);
          for(const [path] of calls)paths.add(path);
          events[op]=(events[op]||0)+1;
          if(op==='sample'){
            check(k===writes&&Math.abs(items[0]-.002*k)<1e-9,'Clock');
            sample=wanted.has(k)?{k,active:items[1].length,passes:[]}:null;
            contacts=0;stroke=0;prior=items[0];command=null;
          }
          if(op==='state')center=items[1];
          if(op==='anchor')check(k===0&&items[1].length===init.points.length,'Initial contacts');
          if(op==='point'){jac++;contacts++}
          if(op==='solve'){
            const [v,z]=items;
            const [rows,cols,rank,loss,last,normal]=v;
            check(rows===9+n+6*contacts&&cols===n+3*contacts&&rank<=cols,'Solve shape');
            check(normal.every((f,i)=>f>=0||z[i]===99),'Negative force reweight');
            check(calls.some(([p])=>p.endsWith('numpy.linalg.lstsq')),'Missing least-squares call');
            if(sample)sample.passes.push({rank,l2:loss,forces:normal});
            solves++;stroke++;
          }
          if(op==='torque'){command=items[0];check(stroke===3,'Solver passes')}
          if(op==='clip'){
            const controls=items[0];
            check(controls.every((x,i)=>x===Math.max(-init.limit[i],Math.min(init.limit[i],command[init.motor[i]]))),'Torque selection');
            clipped+=controls.filter((x,i)=>Math.abs(x)===init.limit[i]).length;
            writes++;
          }
          if(op==='force'){
            const f=config.shove*init.mass/.1*Number(prior>2&&prior%3<.1)*(-1)**Math.floor(prior/3);
            check(Math.abs(items[0]-f)<1e-8,'Pulse timing');
          }
          if(op==='advance'){
            check(pose?.length===7*init.bodies.length,'Pose update');
            check(max(items[1].slice(0,3).map((x,i)=>x-pose[i+3]))<2e-6,'Render pose mismatch');
            check(stroke===3&&init.points.length===contacts,'Missing support point');
            body=items[1];frames++;
          }
          if(op==='test'){
            check(items[0]===(items[1][2]<.6*init.height),'Fall criterion');
            check(max(items[1].map((x,i)=>x-center[i]))<1e-10,'Scoring read changed');
            if(sample)metrics.push(sample);
            terminal={time:items[2],center:items[1],base:body,fell:items[0]};
            minZ=Math.min(minZ,items[1][2]);k++;
          }
          if(op==='end')check(items[0]>=config.seconds,'Duration');
        }
        if(packet.last)break;
      }
      check(packet.last&&packet.steps===k&&writes===k&&callbacks===k&&frames===k,'Incomplete episode');
      check(solves===3*k&&jac===k*init.points.length,'Missing calls');
      check(cursor===width*k,'Trace length');
      const bytes=new Uint8Array(capture.buffer,0,cursor*8);
      const {bodies,joints,body:initialPose,...meta}=init;
      return {meta,metrics,events,paths:[...paths],ticks:k,solves,jac,clipped,minZ,terminal,
        pulses:packet.pulses,raw:bytes.toBase64()};
    };
    return {python:driver.info.python,numpy:driver.info.numpy};
  });
  const report={commit:ref.commit,menagerie:ref.menagerie,browser:browser.version(),...environment,
    mujoco:'4.2.0',models:{},runs:[]};
  for(const native of ref.runs){
    const {robot,shove,duration:seconds}=native;
    if(chosen.length&&!chosen.includes(robot))continue;
    const key=robot+'-'+shove;
    const data=JSON.parse(readFileSync(join(folder,key+'.json')));
    const input=[{robot,shove,seconds},data.rows.map(r=>r.k)];
    const web=await page.evaluate(x=>globalThis.measured(...x),input);
    const descriptor=data.init;
    for(const name of ['motor','nv','limit','speed','dt','geom2'])assert.deepEqual(web.meta[name],descriptor[name]);
    const initial={};
    for(const name of ['start','params','points'])initial[name]=maxError(web.meta[name].flat(),descriptor[name].flat());
    initial.height=Math.abs(web.meta.height-descriptor.height);
    initial.mass=Math.abs(web.meta.mass-descriptor.mass);
    assert(Math.max(...Object.values(initial))<1e-10);
    const binding=report.models[robot]??={initial,paths:web.paths};
    const pass={count:0,rankDiff:0,maxInitialForce:0,maxInitialLoss:0};
    for(const [i,row] of web.metrics.entries()){
      assert.equal(row.k,data.rows[i].k);
      for(const [j,item] of row.passes.entries()){
        const r=data.rows[i].passes[j];
        pass.count++;
        pass.rankDiff+=Number(item.rank!==r.rank);
        if(row.k===0){
          pass.maxInitialForce=Math.max(pass.maxInitialForce,maxError(r.forces,item.forces));
          pass.maxInitialLoss=Math.max(pass.maxInitialLoss,Math.abs(r.l2-item.l2));
        }
      }
    }
    const nativeBytes=readFileSync(join(folder,key+'.bin'));
    const webBytes=Buffer.from(web.raw,'base64');
    const detail=compare(nativeBytes,webBytes,descriptor.nv);
    assert.equal(detail.ticks,Math.min(native.ticks,web.ticks));
    assert.equal(detail.pushDiff,0);
    const match=native.fell===web.terminal.fell;
    const row={robot,shove,seconds,match,...web.terminal,ticks:web.ticks,pushTicks:web.pulses,
      solves:web.solves,jac:web.jac,clipped:web.clipped,events:web.events,pass,detail};
    report.runs.push(row);
    console.log(key,web.ticks,match,web.terminal.fell,web.terminal.center[0].toFixed(5),native.center[0].toFixed(5),
      detail.maximum.comM.toPrecision(3),detail.maximum.torqueNm.toPrecision(3),detail.contactDiff);
  }
  assert.deepEqual(errors,[]);
  writeFileSync(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
