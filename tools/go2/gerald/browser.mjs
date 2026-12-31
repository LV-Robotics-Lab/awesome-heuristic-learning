// Run the same single episode as the website. No reference trajectory, verdict,
// sensor stream or action enters the worker. Node compares the output records.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,createReadStream,appendFileSync,existsSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {join,resolve} from 'node:path';
import {context} from '../context.mjs';

const [site,input,destination,traceMode='one',match='']=process.argv.slice(2);
assert(site&&input&&destination,'node browser.mjs SITE native.jsonl out [none|one|all] [test:seed,...]');
assert(['one','all','none'].includes(traceMode));
const out=resolve(destination);
mkdirSync(join(out,'models'),{recursive:true});
const rows=join(out,'chrome.jsonl');
const select=new Set(match.split(',').filter(Boolean));
const seen=new Map();
const remember=row=>seen.set(row.test+':'+row.seed,{test:row.test,digest:row.digest,trace:!!row.trace});
if(existsSync(rows)){
  const prior=createInterface({input:createReadStream(rows)});
  for await(const line of prior){
    remember(JSON.parse(line));
  }
}
const {browser,page,origin,errors}=await context(site,'.');
try{
  await page.goto(origin+'/go2-test');
  const runtime=await page.evaluate(async()=>{
    const {init}=await import('/lab/go2/gerald/engine.js');
    const {project}=await import('/lab/go2/gerald/state.js');
    const {program,value}=await import('/lab/go2/gerald/guide.js');
    const d=await init(new AbortController().signal);
    const check=(ok,note)=>{if(!ok)throw Error(note)};
    const hash=async a=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',a))].map(n=>n.toString(16).padStart(2,'0')).join('');
    const t=(en,cn)=>en;
    globalThis.compare=async(cfg,trace)=>{
      const expected=program(cfg.test,t);
      const lines=new Map(expected.lines.map(([line,,,path])=>[line,path||'zou4.py']));
      const official=cfg.test.startsWith('official');
      const data=new Float64Array(12800*240);
      let n=0,used=0,last,terrain;
      const samples=[];
      d.observe((step,m,body)=>{
        n=step;
        const fields=[body.qpos,body.qvel,body.ctrl,body.sensordata,body.xfrc_applied];
        if(step===1)terrain=Float32Array.from(m.hfield_data);
        for(const a of fields){data.set(a,used);used+=a.length}
        if(step===1||step%25===0)samples.push([step,...fields[0],...fields[1],...fields[2],...fields[3]]);
        last=body;
      });
      const paths=new Set(),visited={},phase=[],limits=[],decisions=[];
      let result,step=0,drawn=0,cycles=0,reads=0,coast=0,angles=0,peakError=0,shoves=0;
      if(!trace){
        const run=d.direct(cfg);result=run.result;
        check(run.steps===n,'Missing native callback');
      }else{
        const it=d.run(cfg);
        let s,done=false,previous=null,queued=[],age=0,soft=false;
        const at={};
        while(!done){
          const count=step<48?1:448;
          it.requestStops(count);
          for(let i=0;i<count;i++){
            const e=it.next().value;
            step++;
            check(step<400000,'Event limit');
            const path=lines.get(e.pos);
            check(path&&d.info.src[path].split('\n')[e.pos-1].trim(),'Missing '+cfg.test+' L'+e.pos);
            check(e.owner?.includes('run.one'),'No enclosing call for '+e.op);
            check(!!value(e,t),'No readout at '+e.op);
            visited[e.op]=(visited[e.op]||0)+1;
            for(const c of e.calls)paths.add(c.path);
            const old=s;s=project(s,e,cfg.test);
            if(!phase.length||phase.at(-1)[0]!==s.phase)phase.push([s.phase,Number(s.trial.toFixed(4))]);
            if(e.op==='physics'||e.op==='start'||e.op==='settle'){
              check(e.body===s.body,'Wrong kinematics');
              const root=3*s.model.names.length+4;
              for(let k=0;k<7;k++){
                const delta=Math.abs(s.q[k]-e.body[k<3?3+k:root+k-3]);
                peakError=Math.max(peakError,delta);
                check(delta<1e-5,'Wrong root transform');
              }
              if(e.op!=='start')drawn++;
            }else check(old?.time===s.time&&old?.body===s.body,'Motion without physics');
            if(e.op==='sample'||e.op==='packet')age=0;
            if(e.op==='lost')age+=.004;
            if(e.op==='read'){
              reads++;
              check(e.owner.endsWith('P.step'),'No P.step');
              check(e.cycle===reads&&s.age===age,'Bad observation age');
              if(s.stale)for(let j=0;j<4;j++)check(s.read[j].every((v,i)=>v===previous[j][i]),'Frozen packet changed');
              if(s.command!==previous?.[5])decisions.push([reads,s.command]);
              previous=s.read;
            }
            if(e.op==='limp')soft=true;
            if(soft)check(e.op!=='target','Damping latch opened');
            if(e.op==='queue')queued.push([e.items[1],s.next,e.items[3]]);
            if(e.op==='accept'){
              const head=queued.shift();
              check(head&&head[0]===e.items[0]&&head[2]===s.soft&&head[1].every((x,k)=>x===s.target[k]),'Bad delayed command');
            }
            if(e.op==='feet')check(e.calls.some(c=>c.path.endsWith('P.plan')&&c.n===3),'No three gait calls');
            if(e.op==='inverse')check(e.calls.some(c=>c.path.endsWith(' › ik')&&c.n===3),'No three IK calls');
            if(e.op==='shove'||e.op==='twist')shoves++;
            if(e.op==='physics'||e.op==='settle')check(e.calls.some(c=>c.path.endsWith('mujoco.mj_step')),'Missing solver');
            if(e.op==='target'||e.op==='limp'){angles+=s.next.length;check(s.next.every(Number.isFinite),'Angles')}
            if(e.op==='physics'&&s.stop)coast++;
            if(e.last){result=s.result;done=true;break}
          }
        }
        check(drawn===n&&s.steps===n,'Frame count');
        check(angles===12*reads&&reads>0,'Target count');
        if(cfg.test==='push')check(shoves>0,'Missing shove');
        if(cfg.test==='topple')check(shoves>0,'Missing twist');
        if(cfg.test.startsWith('sensor_'))check(visited.lost>0,'Missing gap');
        if(cfg.test==='slip')check(s.model.pyramid&&s.model.impratio===1,'Wrong slip contact');
        check(s.model.dt===(cfg.test==='official5'?.005:.002),'Wrong step size');
      }
      if(samples.at(-1)?.[0]!==n)samples.push([n,...last.qpos,...last.qvel,...last.ctrl,...last.sensordata]);
      d.observe(null);
      return {result,steps:n,digest:await hash(data.subarray(0,used)),heightDigest:await hash(terrain),
        samples,xml:d.xml(),trace:trace?{events:step,drawn,reads,angles,peakError,shoves,coast,phase,decisions,visited,paths:[...paths]}:null};
    };
    return {python:d.info.python,numpy:d.info.numpy,js:navigator.userAgent};
  });
  writeFileSync(join(out,'runtime.json'),JSON.stringify({...runtime,chrome:browser.version()},null,2)+'\n');
  console.log(runtime);
  const traced=new Set();
  for(const prior of seen.values())if(prior.trace)traced.add(prior.test);
  for await(const line of createInterface({input:createReadStream(input)})){
    const source=JSON.parse(line);
    if(source.revision)continue;
    const {test,seed}=source,key=test+':'+seed;
    if(select.size&&!select.has(key)&&!select.has(test))continue;
    const trace=traceMode==='all'||traceMode==='one'&&!traced.has(test);
    if(seen.has(key)&&(!trace||seen.get(key).trace))continue;
    const t=Date.now(),run=flag=>page.evaluate(([c,b])=>globalThis.compare(c,b),[{test,seed},flag]);
    const trial=await run(false);
    if(seen.has(key))assert.equal(trial.digest,seen.get(key).digest,'Changed uninstrumented run '+key);
    const file=join(out,'models',test.startsWith('official')?'unitree.xml':'menagerie.xml');
    if(existsSync(file))assert.equal(readFileSync(file,'utf8'),trial.xml);
    else writeFileSync(file,trial.xml);
    delete trial.xml;
    if(trace){
      const row=await run(true);
      assert.deepEqual(row.result,trial.result);assert.equal(row.digest,trial.digest);
      assert.equal(row.steps,trial.steps);assert.equal(row.heightDigest,trial.heightDigest);
      trial.trace={...row.trace,traceDigest:row.digest};
      traced.add(test);
    }
    const row={test,seed,...trial};
    appendFileSync(rows,JSON.stringify(row)+'\n');
    remember(row);
    console.log(key,(Date.now()-t)/1000,'seconds',trial.result.passed,trial.result.reasons,'trace',trial.trace?.events,
      'matches native verdict',trial.result.passed===source.result.passed);
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
