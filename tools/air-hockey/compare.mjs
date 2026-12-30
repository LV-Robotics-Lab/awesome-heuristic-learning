// The live runner receives only a policy key and a seed. After the closed-loop
// pass, a separate policy-only check supplies the same inputs to both policies.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {mkdir,writeFile} from 'node:fs/promises';

const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const upstream=process.argv[2]||process.env.UPSTREAM;
if(!upstream)throw Error('Supply the pinned repository path as the first argument.');
const ref=JSON.parse(gunzipSync(execFileSync(process.env.PYTHON||'python3',
  ['-B',join(here,'native.py'),resolve(upstream)],{maxBuffer:32*1024*1024,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}})));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const summary={commit:ref.commit,python:ref.python,numpy:ref.numpy,gymnasium:ref.gymnasium,
  chrome:browser.version(),trials:0,steps:0,ops:0,helpers:0,sameInputMatches:0,models:{}};
const metrics=['initial','action','lead','target','ik','joints','speed','mallet','contact','puck','obs','reward','score'];
const rows=[['policy','seed','steps','goal','hits','wall_steps','native_score','browser_score',
  'equal_action_vectors','operations',...metrics.map(k=>'max_abs_'+k)]];
function delta(x,y){
  if(Array.isArray(x)){
    assert(Array.isArray(y)&&x.length===y.length);
    return Math.max(0,...x.map((z,i)=>delta(z,y[i])));
  }
  if(typeof x!=='number'){assert.equal(x,y);return 0}
  assert(Number.isFinite(y));
  return Math.abs(x-y);
}
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const blank=new URL('air-compare.html',site).href;
  await page.route(blank,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Air Hockey</title>'}));
  await page.goto(blank);
  const commit=await page.evaluate(async()=>{
    const {scripts,experiment,display,evaluate}=await import('./lab/air-hockey/engine.js');
    const {decision,reset}=await import('./lab/air-hockey/kernel.js');
    const {upstream}=await import('./lab/air-hockey/upstream.js');
    const {Runner}=await import('./lab/runner.js');
    const files=await scripts();
    const source=files['kernel.js'].split('\n');
    const check=(x,why)=>{if(!x)throw Error(why)};
    window.free=({kind,seed})=>{
      const task=experiment(files,{kind,seed});
      const runner=new Runner(task);
      const s=task.state,frames=[],initial=s.obs;
      let ops=0,helpers=0;
      while(!runner.done){
        if(!runner.next())continue;
        const op=runner.ops.at(-1),row=task.rows[op.line],live=task.live;
        check(row.key===live.key&&op.line===live.line&&op.value===display(live.raw),'wrong active operation');
        check(source[row.line-1].trimStart().startsWith(row.code),'source range');
        check(op.owner.endsWith(' › '+row.fn),'missing active function');
        check(task.turn===runner.sequence,'solver and gallery clocks');
        if(['joint','rate','delta'].includes(row.key))check(live.raw[1]!==undefined,'component result');
        const entered=(op.calls||[]).map(p=>p.path);
        if(row.key==='tip')check(entered.some(x=>x.endsWith(' › forward')),'FK call');
        if(row.key==='feedback')check(entered.some(x=>x.endsWith(' › observe › forward')),'sensor FK call');
        if(row.key==='sample')check(op.calls.length===1&&op.calls[0].n===3,'Box draws');
        helpers+=(op.calls||[]).reduce((sum,c)=>sum+c.n,0);
        ops++;
        if(row.key!=='score')continue;
        const at=key=>runner.ops.filter(o=>task.rows[o.line].key===key);
        for(const key of ['read','strike','target','touch','edge','right','left','goal','feedback'])
          check(at(key).length===1,key+' visits');
        check(at('override').length===Number(s.strike>.5),'strike override');
        check(at('hit').length===Number(s.entered),'contact edge');
        check(at('launch').length===Number(s.touching&&s.strike>.5),'directed hit');
        for(const key of ['delta','joint','rate'])check(at(key).length===3,key+' servo repeats');
        check(at('angles')[0].owner==='tick › step › servo › inverse','IK path');
        check(at('bonus').length===Number(s.goal),'goal branch');
        check(at('wall').length===Number(s.wall),'wall branch');
        frames.push({
          tests:s.tests,action:s.action,lead:s.lead,ik:s.ik,
          target:[...s.target,s.strike],mallet:[...s.tip,...s.tipSpeed],
          contact:[s.distance,s.rel,s.power],wall:s.wall,
          obs:s.obs,reward:s.reward,puck:[...s.puck,...s.velocity],joints:s.q.slice(),speed:s.rate.slice(),
          touching:s.touching,goals:Number(s.goal),hits:s.hits,walls:s.walls,ended:s.goal,timeout:s.timeout,
        });
      }
      const direct=evaluate(kind,seed);
      check(s.score===direct.score&&s.n===direct.steps&&s.goal===direct.goal,'comparison drift');
      return {frames,initial,score:s.score,ops,helpers};
    };
    window.isolated=({kind,seed,inputs})=>{
      const s=reset(kind,seed);
      return inputs.map(obs=>{
        s.obs=obs;
        const step=decision(s);
        while(!step.next().done){}
        return s.action;
      });
    };
    return upstream.commit;
  });
  assert.equal(commit,ref.commit);
  for(const [kind,trials] of Object.entries(ref.trials)){
    const max={},scores=[];
    let goals=0,steps=0,exact=0;
    for(const trial of trials){
      const {seed}=trial;
      const live=await page.evaluate(o=>window.free(o),{kind,seed});
      const tag=kind+' '+seed;
      assert.equal(live.frames.length,trial.frames.length,tag);
      summary.ops+=live.ops;summary.helpers+=live.helpers;
      const diffs={};
      const collect=(key,x,y)=>{
        const d=delta(x,y);
        diffs[key]=Math.max(d,diffs[key]||0);
        max[key]=Math.max(d,max[key]||0);
        return d;
      };
      assert.equal(collect('initial',trial.initial,live.initial),0);
      collect('score',trial.score,live.score);
      let equal=0;
      trial.frames.forEach((frame,i)=>{
        const actual=live.frames[i];
        for(const key of ['tests','wall','touching','goals','hits','walls','ended','timeout'])
          assert.deepEqual(frame[key],actual[key],tag+' #'+(i+1)+' '+key);
        for(const name of metrics){
          if(name in frame&&collect(name,frame[name],actual[name])===0&&name==='action')equal++;
        }
      });
      const end=live.frames.at(-1);
      rows.push([kind,seed,live.frames.length,end.goals,end.hits,end.walls,trial.score,live.score,
        equal,live.ops,...metrics.map(k=>diffs[k]??'')]);
      goals+=end.goals;steps+=live.frames.length;exact+=equal;scores.push(live.score);
      summary.trials++;summary.steps+=live.frames.length;
    }
    assert.equal(steps,ref.aggregate[kind].steps);
    assert.equal(goals,ref.aggregate[kind].goals);
    const mean=scores.reduce((z,v)=>z+v,0)/scores.length;
    for(const [key,d] of Object.entries(max)){
      const limit=kind==='initial'?(key==='score'?1e-5:key==='action'?2e-5:2e-4):1e-8;
      assert(d<limit,kind+' '+key+' '+d);
    }
    if(kind!=='initial')assert.equal(exact,steps);
    summary.models[kind]={goals,steps,exactActions:exact,nativeMean:ref.aggregate[kind].mean,browserMean:mean,max};
    console.log(kind,steps,'steps',goals,'goals',max.score,'max final score difference');
  }
  // Exercise the JS policy in isolation on unmodified Python observations.
  // No reference observation is made available to the live rollout above.
  for(const [kind,trials] of Object.entries(ref.trials)){
    for(const {seed,initial,frames} of trials){
      const inputs=[initial,...frames.slice(0,-1).map(f=>f.obs)];
      const actions=await page.evaluate(o=>window.isolated(o),{kind,seed,inputs});
      assert.equal(actions.length,frames.length);
      for(const [i,a] of actions.entries()){
        assert.equal(delta(frames[i].action,a),0,kind+' '+seed+' action '+i);
        summary.sameInputMatches++;
      }
    }
  }
  assert.equal(summary.trials,60);
  assert.equal(summary.sameInputMatches,summary.steps);
  assert.deepEqual(errors,[]);
  console.log(summary.steps,'control steps',summary.ops,'operations',summary.helpers,'helper calls');
  if(process.env.OUT){
    const out=resolve(process.env.OUT);
    await mkdir(out,{recursive:true});
    await writeFile(join(out,'results.csv'),rows.map(r=>r.join(',')).join('\n')+'\n');
    await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  }
}finally{await browser.close()}
