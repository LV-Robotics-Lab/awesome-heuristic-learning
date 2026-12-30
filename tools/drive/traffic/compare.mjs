// The page receives a task and a seed only. Compare each browser rollout
// with its native recording outside the page, after the last decision.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const [input,...modes]=process.argv.slice(2);
if(!input)throw Error('Pass the reference folder produced by native.py and optionally highway or roundabout.');
const profile=JSON.parse(await readFile(join(input,'profile.json')));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const fields=['x','y','heading','speed','steering','acceleration','targetSpeed','timer','delta','impactX','impactY',
  'lane','target','crash','pending'];
const tolerances=[1e-5,1e-5,1e-5,1e-8,.003,1e-8,0,1e-10,0,1e-8,1e-8,0,0,0,0];
const report={native:profile,chrome:browser.version(),results:{}};
const rows=[];
function close(a,b,tolerance=1e-9){
  const d=Math.abs(a-b);
  if(!(d<=tolerance))throw Error([a,b,d,tolerance].join(' '));
  return d;
}
function stats(rows){
  const count=rows.length,sum=key=>rows.reduce((s,r)=>s+r[key],0),mean=key=>sum(key)/count;
  const se=key=>Math.sqrt(rows.reduce((s,r)=>s+(r[key]-mean(key))**2,0)/Math.max(1,count-1)/count);
  return {count,actions:sum('steps'),crashes:sum('crash'),
    publishedMatches:rows.filter(r=>r.published===true).length,meanNative:mean('native'),
    meanBrowser:mean('browser'),seBrowser:se('browser')};
}
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const url=new URL('traffic-check.html',site).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Traffic test</title>'}));
  await page.goto(url);
  const info=await page.evaluate(async()=>{
    const {Runner}=await import('./lab/runner.js');
    const {release}=await import('./lab/drive/source.js');
    const {display}=await import('./lab/drive/engine.js');
    const {packet}=await import('./lab/drive/traffic/dynamics.js');
    const {experiment,scripts,groups}=await import('./lab/drive/traffic/engine.js');
    const files=await scripts(),lines=Object.fromEntries(Object.entries(files).map(([name,text])=>[name,text.split('\n')]));
    const check=(ok,what)=>{if(!ok)throw Error(what)};
    const names={margin:'safety',risk:'mergeRisk',ahead:'space',egoArc:'arc',otherArc:'arc',apply:'driver',
      actuator:'driver',motion:'bicycle',contacts:'collisions',sense:'observe'};
    const bytes=buffer=>{
      const data=new Uint8Array(buffer);
      if(data.toBase64)return data.toBase64();
      let text='';
      for(let i=0;i<data.length;i+=8192)text+=String.fromCharCode(...data.subarray(i,i+8192));
      return btoa(text);
    };
    window.run=({kind,seed})=>{
      const task=experiment(files,{kind,seed}),s=task.state,runner=new Runner(task);
      const obs=new Float32Array((1+s.limit)*25),states=new Float64Array((1+s.limit*s.hz)*s.cars.length*15);
      const commands=[],counts=Object.fromEntries(task.rows.map(row=>[row.key,0]));
      let helpers=0,total=0,p=0;
      const capture=()=>{for(const v of s.cars){states.set(packet(v),p);p+=15}};
      capture();obs.set(s.obs);
      for(const row of task.rows){
        const line=lines[row.file][row.line-1].trimStart();
        check(line.startsWith(row.code)&&line.includes("yield measure('"+row.key+"',"),'source '+row.key);
      }
      while(!runner.done){
        const t=s.t;
        let applied=0,advanced=0,reads=0,last=0,chosen=0;
        while(runner.next()){
          const op=runner.ops.at(-1),row=task.rows[op.line],live=task.live,key=live.key;
          total++;counts[key]++;
          check(row.key===key&&op.line===live.line&&op.value===live.value,'active row');
          check(task.turn===runner.sequence&&task.action.t===t&&live.line===task.at.get(key),'policy tick');
          if(counts[key]<3)check(display(live.raw)===op.value,'value');
          const policy=row.file===kind+'.js';
          check(op.owner.startsWith('tick › '+(policy?kind:'simulate'))&&op.owner.endsWith(' › '+row.fn),'owner '+op.owner);
          if(row.fn==='project')check(op.owner.endsWith(' › solve › project'),'projection');
          if(row.fn==='solve'&&key==='candidate')check(op.owner.split(' › ').length===3+live.raw[0],'search depth');
          if(names[key]){
            const call=op.calls?.[0];
            check(call?.path===op.owner+' › '+names[key]&&call.n===(key==='motion'?s.cars.length:1),'helper '+key);
          }
          if(op.calls)for(const call of op.calls)helpers+=call.n;
          if(key==='choice'||key==='inside')chosen++;
          if(key==='apply')check(chosen===1&&++applied===1&&task.action.action===s.command,'command');
          if(key==='contacts'){
            const tested=op.calls.filter(c=>c.path===op.owner+' › collisions › contact');
            check(tested.length===1&&tested[0].n===(s.ring?10:20),'contact count');
          }
          if(key==='apply'||key==='actuator'){
            check(op.calls.some(c=>c.path===op.owner+' › driver › steering'),'steering');
          }
          if(key==='traffic'){
            const paths=op.calls.filter(c=>c.path===op.owner+' › background');
            check(paths.reduce((n,c)=>n+c.n,0)===s.cars.length-1,'traffic');
          }
          if(key==='motion'){
            check(applied===1&&task.frame===s.steps+1&&task.trail.at(-1)[0]===s.ego.x&&live.raw[1]===s.ego.y,'pose');
          }
          if(key==='clock'){
            check(++advanced===s.steps-s.hz*t&&s.steps===task.frame,'substep');
            capture();
          }
          if(key==='sense'){check(advanced===s.hz,'phase');obs.set(s.obs,(t+1)*25);reads++}
          if(key==='return'){check(reads===1,'readout');last++}
        }
        check(last===1&&runner.count===t+1&&s.t===t+1,'time');
        commands.push([s.command,s.reward,s.ego.speed,s.memory]);
      }
      return {hz:s.hz,cars:s.cars.length,steps:s.t,score:s.score,mean:s.sumSpeed/s.t,crash:s.ego.crash,
        term:s.ended,trunc:s.timeout,rng:s.rng,commands,total,helpers,counts,
        obs:bytes(obs.slice(0,25*(s.t+1)).buffer),states:bytes(states.slice(0,p).buffer)};
    };
    return {commit:release.commit,groups};
  });
  assert.equal(info.commit,profile.commit);
  const sequence=(a,n)=>Array.from({length:n},(_,i)=>a+i);
  const plan=[sequence(70040000,256),sequence(0,32),sequence(100,128)];
  assert.deepEqual(info.groups,{highway:plan,roundabout:plan});
  for(const kind of modes.length?modes:Object.keys(info.groups)){
    const seeds=process.env.SEEDS?process.env.SEEDS.split(',').map(Number):info.groups[kind].flat();
    assert.equal(new Set(seeds).size,seeds.length);
    const result=report.results[kind]={decisions:0,physics:0,vehicleFrames:0,operations:0,helpers:0,visits:{},
      sensorValues:0,sensorDifferences:0,maxSensor:0,maxMemory:0,maxReturn:0,maxSteerCase:null,
      maxDifference:Object.fromEntries(fields.map(k=>[k,0]))};
    for(const [index,seed] of seeds.entries()){
      const run=await page.evaluate(opts=>window.run(opts),{kind,seed});
      const file=gunzipSync(await readFile(join(input,kind,seed+'.gz')));
      const cut=file.indexOf(10),ref=JSON.parse(file.subarray(0,cut)),data=file.subarray(cut+1);
      for(const key of ['hz','cars','steps','crash','term','trunc'])assert.equal(run[key],ref[key],kind+' '+seed+' '+key);
      assert.equal(ref.seed,seed);
      assert.equal(ref.author_match,seed>=70040000?true:null);
      assert.deepEqual(run.rng,{...ref.rng.state,pending:ref.rng.has_uint32?ref.rng.uinteger:null});
      result.maxReturn=Math.max(result.maxReturn,close(run.score,ref.score));
      close(run.mean,ref.mean);
      assert.equal(run.commands.length,ref.decisions.length);
      for(const [i,[a,r,s,m]] of run.commands.entries()){
        const [cmd,reward,speed,memo]=ref.decisions[i];
        assert.equal(a,cmd);
        close(r,reward);
        close(s,speed);
        assert.equal(memo.length,m.length);
        for(const [j,row] of memo.entries()){
          assert.equal(row.length,m[j].length);
          row.forEach((n,k)=>result.maxMemory=Math.max(result.maxMemory,close(n,m[j][k],1e-7)));
        }
      }
      result.decisions+=run.steps;
      result.physics+=run.hz*run.steps;
      result.operations+=run.total;
      result.helpers+=run.helpers;
      for(const [key,n] of Object.entries(run.counts))result.visits[key]=(result.visits[key]||0)+n;
      const obs=Buffer.from(run.obs,'base64'),states=Buffer.from(run.states,'base64');
      const frames=(run.hz*run.steps+1)*run.cars;
      assert.equal(obs.length,(run.steps+1)*100);
      assert.equal(states.length,frames*120);
      assert.equal(data.length,obs.length+states.length);
      result.sensorValues+=obs.length/4;
      result.vehicleFrames+=frames;
      let maxSensor=0,maxPosition=0,maxSteering=0;
      for(let i=0;i<obs.length;i+=4){
        const d=close(obs.readFloatLE(i),data.readFloatLE(i),1e-7);
        if(d)result.sensorDifferences++;
        maxSensor=Math.max(maxSensor,d);
      }
      result.maxSensor=Math.max(result.maxSensor,maxSensor);
      for(let i=0;i<frames;i++)for(let j=0;j<15;j++){
        const offset=i*120+j*8;
        const d=close(states.readDoubleLE(offset),data.readDoubleLE(offset+obs.length),tolerances[j]);
        if(j<2)maxPosition=Math.max(maxPosition,d);
        if(j===4){
          maxSteering=Math.max(maxSteering,d);
          if(d>result.maxDifference.steering)result.maxSteerCase={seed,frame:Math.floor(i/run.cars),id:i%run.cars,
            speed:states.readDoubleLE(i*120+24)};
        }
        result.maxDifference[fields[j]]=Math.max(result.maxDifference[fields[j]],d);
      }
      rows.push({kind,seed,group:seed>=70040000?'test':seed<32?'dev':'extra',steps:run.steps,crash:+run.crash,
        native:ref.score,browser:run.score,meanSpeed:run.mean,published:ref.author_match,maxPosition,maxSteering,maxSensor});
      if(!index||(index+1)%64===0||index+1===seeds.length)console.log(kind,index+1,seed,run.steps,run.score);
    }
    result.groups={};
    for(const group of ['test','dev','extra']){
      const set=rows.filter(r=>r.kind===kind&&r.group===group);
      if(set.length)result.groups[group]=stats(set);
    }
    if(!process.env.SEEDS){
      for(const [key,count] of Object.entries(result.visits))assert(count>0,'Not reached '+kind+' '+key);
      assert.equal(result.groups.test.publishedMatches,256);
      assert.equal(result.decisions,result.visits.return);
      assert.equal(result.physics,result.visits.clock);
    }
    console.log(kind,JSON.stringify(result));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
if(process.env.OUT){
  const out=process.env.OUT;
  await mkdir(out,{recursive:true});
  await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2)+'\n');
  const table=[Object.keys(rows[0]),...rows.map(r=>Object.values(r))];
  await writeFile(join(out,'results.csv'),table.map(row=>row.join(',')).join('\n')+'\n');
}
