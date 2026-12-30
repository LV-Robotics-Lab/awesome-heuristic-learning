// Exhaust the real browser runner. Only the verifier sees the native outputs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const native=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-B',join(here,'native.py')],
  {maxBuffer:32*1024*1024}));
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const paths=process.env.TRACE_FILE?JSON.parse(await readFile(process.env.TRACE_FILE,'utf8')):null;
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const groups=['sensor','raw','selected','applied','dynamics','reward','score'];
const details=[['task','program','condition','seed','steps','reused','native','browser',
  'peer_native','peer_browser',...groups.map(k=>'max_abs_'+k)]];
const fields=['training_score','training_delta','clean_score','perturbed_mean_score',
  'perturbed_worst_score','robustness_score','brittleness_gap'];
const classes=Object.keys(native.audits.lander_anchor.class_scores);
const audit=[['task','program','audit_pass','training_pass',...fields,...classes,'max_abs_difference']];
const maxErrors={}, counts={runs:0,steps:0,ops:0,helpers:0,sticky:0};
let version;
function difference(a,b){
  if(Array.isArray(a)){
    assert.equal(a.length,b.length);
    return Math.max(0,...a.map((v,i)=>difference(v,b[i])));
  }
  if(typeof a!=='number'){assert.equal(a,b);return 0}
  assert(Number.isFinite(b));
  return Math.abs(a-b);
}
function verify(max,key,delta){
  max[key]=Math.max(max[key]||0,delta);
  maxErrors[key]=Math.max(maxErrors[key]||0,delta);
}
function category(k){
  if(k==='obs')return 'sensor';
  if(['raw','selected'].includes(k))return k;
  if(['act','ux','uy','thr','trq','u_act','reused'].includes(k))return 'applied';
  return ['ep_sum','wall_factor','reward_sum','step_rewards','crash_pen','haz_pen'].includes(k)?'reward':'dynamics';
}
const key=r=>[r.task,r.mode,r.condition,r.seed].join('/');
const refs=Object.fromEntries(native.runs.map(row=>[key(row),row]));
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const blank=new URL('loopback-test.html',site).href;
  await page.route(blank,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Loopback check</title>'}));
  await page.goto(blank);
  await page.evaluate(async()=>{
    const {open}=await import('./lab/loopback/python.js');
    const {experiment,rewards,reading}=await import('./lab/loopback/engine.js');
    const {Runner}=await import('./lab/runner.js');
    const api=await open();
    const check=(value,label)=>{if(!value)throw Error(label)};
    window.verify=async({bench,controller,stress,seed,checkPaths})=>{
      const task=experiment(api,{bench,controller,stress,seed}),r=new Runner(task);
      let steps=0,ops=0,helpers=0,routed=0;
      const states=[],trace=[],helpersSeen=[];
      while(!r.done){
        const active=r.next();
        if(!active)continue;
        const e=task.event,op=r.ops.at(-1),row=task.rows[op.line];
        ops++;
        check(op.line===e.line&&e.key===row.key&&op.value===reading(e),'wrong line or value');
        check(op.owner==='tick › '+e.owner&&e.owner.endsWith(row.fn),'wrong runtime frame');
        check(r.sequence===e.state.step_idx+1,'cycle and benchmark clock differ');
        const calls=(op.calls||[]).flatMap(c=>Array(c.n).fill(c.path));
        check(calls.length===e.calls.length&&calls.every((v,i)=>v==='tick › '+e.calls[i]),'helper path');
        helpers+=calls.length;
        if(checkPaths){
          const raw=s=>s.slice('tick › '.length);
          trace.push([row.file,row.line,raw(op.owner),typeof e.value==='boolean'?e.value:null]);
          helpersSeen.push(...calls.map(raw));
        }
        if(e.key==='selected')check(calls.some(c=>c.endsWith(' › select_action')),'projection missing');
        if(e.key==='dyn_w'){
          const sum=a=>a.reduce((s,x)=>s+x,0);
          check(Math.abs(sum(e.value)-sum(task.weights))<1e-12,'dynamic budget');
          routed++;
        }
        if(rewards.includes(e.key)){
          check(e.state.step_idx===steps&&e.other.step_idx===steps,'incomplete update');
          check(r.ops.filter(x=>x.owner.endsWith(' › delta')&&task.rows[x.line].key==='delta').length===task.weights.length,'residual calls');
          for(const tag of ['obs','anchor_h0','predict_raw','selected']){
            check(r.ops.filter(x=>task.rows[x.line].key===tag).length===1,tag);
          }
          const applied=r.ops.filter(x=>['apply','reuse'].includes(task.rows[x.line].key));
          check(applied.length===1&&task.rows[applied[0].line].key===(e.state.reused?'reuse':'apply'),'sticky branch');
          states.push([e.state,e.other]);
          steps++;
        }
      }
      check(task.event.done&&task.event.key==='score'&&r.completed,'terminal line');
      check(routed===(controller==='dynamic'?steps:0),'wrong routing mode');
      const direct=api.direct(bench,controller,stress,seed);
      check(task.event.state.score===direct,'instrumentation affected score');
      check(task.event.other.score===api.direct(bench,task.against,stress,seed),'comparison drift');
      let pathHash=null;
      if(checkPaths){
        const payload=new TextEncoder().encode(JSON.stringify([trace,helpersSeen]));
        const hash=await crypto.subtle.digest('SHA-256',payload);
        pathHash=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
      }
      return {steps,ops,helpers,pathHash,against:task.against,used:task.used,
        score:task.event.state.score,peer:task.event.other.score,states};
    };
    window.audit=(a,b)=>api.audit(a,b);
    window.runtime=api.reset('lander','anchor','clean',101).python;
    window.releasePython=()=>api.close();
  });
  version=await page.evaluate(()=>window.runtime);
  const checked=new Set();
  for(const row of native.runs){
    const {task:bench,mode:controller,condition:stress,seed}=row;
    const id=bench+'_'+controller;
    if(!checked.has(id)){
      const a=native.audits[id],b=await page.evaluate(([k,m])=>window.audit(k,m),[bench,controller]);
      assert.equal(a.passed,b.passed,id);
      const training=x=>x.training_delta==null?'':x.training_delta>=1e-9;
      assert.equal(training(a),training(b),id);
      const list=o=>[...fields.map(k=>o[k]),...classes.map(k=>o.class_scores[k])];
      const delta=difference(list(a),list(b));
      verify({},'audit',delta);
      audit.push([bench,controller,b.passed,training(b),...list(b),delta]);
      checked.add(id);
    }
    const result=await page.evaluate(o=>window.verify(o),{bench,controller,stress,seed,checkPaths:!!paths});
    if(paths)assert.equal(result.pathHash,paths[key(row)],key(row)+' native operation and call sequence');
    const peer=refs[key({...row,mode:result.against})];
    assert.equal(row.frames.length,result.steps);
    assert.equal(row.frames.filter(s=>s.reused).length,result.used);
    const max={};
    result.states.forEach(([actual,other],i)=>{
      for(const [expected,observed,second] of [[row.frames[i],actual,false],[peer.frames[i],other,true]]){
        for(const [field,value] of Object.entries(expected)){
          if(second&&(field==='raw'||field==='reused'))continue;
          const delta=difference(value,observed[field]);
          verify(max,category(field),delta);
          if(['act','px','reused'].includes(field)||bench==='corridor'&&field==='selected')
            assert.equal(delta,0,key(row)+' step '+i+' '+field);
        }
      }
    });
    verify(max,'score',Math.max(difference(row.score,result.score),difference(peer.score,result.peer)));
    details.push([bench,controller,stress,seed,result.steps,result.used,row.score,result.score,
      peer.score,result.peer,...groups.map(k=>max[k])]);
    counts.runs++;counts.steps+=result.steps;counts.ops+=result.ops;
    counts.helpers+=result.helpers;counts.sticky+=result.used;
    if(counts.runs%96===0)console.log(bench,counts.runs,JSON.stringify(maxErrors));
  }
  await page.evaluate(()=>window.releasePython());
  assert.deepEqual(errors,[]);
  assert.equal(checked.size,16);
  assert.equal(counts.steps,13248);
  assert.equal(counts.runs,384);
  const summary={native:native.python,chrome:browser.version(),pyodidePython:version,...counts,
    nativePathMatches:paths?counts.runs:0,maxErrors};
  console.log(JSON.stringify(summary,null,2));
  const tolerance={audit:1e-10,score:1e-10,dynamics:1e-8,reward:1e-8,sensor:1e-12,raw:1e-12,selected:1e-12,applied:1e-12};
  for(const [name,delta] of Object.entries(maxErrors))assert(delta<tolerance[name],[name,delta]);
  if(process.env.OUT){
    const write=(name,rows)=>writeFile(join(process.env.OUT,name+'.csv'),rows.map(r=>r.join(',')).join('\n')+'\n');
    await mkdir(process.env.OUT,{recursive:true});
    await write('results',details);await write('audit',audit);
    await writeFile(join(process.env.OUT,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  }
}finally{await browser.close()}
