// Single Chromium renderer. Every episode uses the same worker modules,
// runner, MuJoCo build and public actor inputs as the live exhibition.
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {local} from './offline.mjs';
import {strict as assert} from 'node:assert';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const [root,dir,...filters]=process.argv.slice(2);
const read=path=>readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const out=join(dir,'chrome.jsonl');
const key=row=>row.policy+'-'+row.seed;
const have=new Set((existsSync(out)?read(out):[]).map(key));
const todo=read(join(dir,'native.jsonl')).filter(row=>!have.has(key(row))&&
  (!filters.length||filters.includes(row.policy)||filters.includes(key(row))));
if(!todo.length)process.exit(0);
const started=performance.now();
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--disable-gpu','--disable-background-networking','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  await local(page.context(),root);
  page.on('pageerror',e=>{throw e});
  await page.goto(new URL('lab/envpool/cpg/pins.js',root).href);
  const version=await page.evaluate(async()=>{
    const [{open,world},{Runner},{experiment},{modes},{segments}]=await Promise.all([
      import('./engine.js'),import('../../runner.js'),import('./index.js'),import('./modes.js'),import('./forecasts.js')
    ]);
    const engine=await open(new AbortController().signal);
    const assert=(v,msg)=>{if(!v)throw Error(msg)};
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      v=>v.toString(16).padStart(2,'0')).join('');
    const delta=(actual,expected,width)=>{
      let max=0,first=0,over=0,count=0;
      for(let i=0;i<Math.min(actual.length,expected.length);i++){
        const diff=Math.abs(actual[i]-expected[i]);
        assert(Number.isFinite(diff),'invalid sample');
        if(diff>0&&!first)first=Math.floor(i/width)+1;
        if(diff>1e-5&&!over)over=Math.floor(i/width)+1;
        if(diff>0)count++;
        max=Math.max(max,diff);
      }
      return {first,over,max,count};
    };
    globalThis.runTrial=async(row,input)=>{
      const name=Object.keys(modes).find(k=>modes[k]===row.policy);
      const mpc=name==='cpg-mpc';
      const {seed}=row,dt=.008;
      const task=experiment(engine,name,a=>a),runner=new Runner(task);
      const native=new Float64Array(Uint8Array.from(atob(input),c=>c.charCodeAt(0)).buffer);
      const n=native.length/24;
      const x=new Float64Array(n*18),v=new Float32Array(n*6);
      for(let i=0;i<n;i++){
        v.set(native.subarray(24*i,24*i+6),6*i);
        x.set(native.subarray(24*i+6,24*i+24),18*i);
      }
      assert(await digest(x)===row.state&&await digest(v)===row.ctrl,'native evidence');
      const sample=a=>({x:a.x.slice(0,a.count*18),v:a.v.slice(0,a.count*6)});
      const setup=()=>{
        const a={x:new Float64Array(18*1000),v:new Float32Array(6*1000),count:0};
        engine.watch((kind,buf,stats)=>{
          if(kind==='reset'){a.reset=buf.slice(0,18);return}
          a.x.set(buf.subarray(0,18),18*a.count);
          a.v.set(buf.subarray(18,24),6*a.count);
          assert(++a.count===stats.moves,'action count');
        });
        return a;
      };
      const check=mpc&&[1000,1008].includes(seed);
      const duplicate=check?world(engine.live.mj,engine.xml):null;
      const inspected={trials:0,fallen:0,adjustments:0,previewSteps:0,maxScoreError:0,forcedSteps:0,poseError:0};
      function verifyForecasts(s){
        const {forecasts}=s;
        assert(forecasts.length===12&&s.candidates===12&&s.forecastStep===s.steps,'forecast frames');
        const top=Math.max(...forecasts.map(f=>f.score));
        assert(s.best===top&&s.choice===1+forecasts.findIndex(f=>f.score===top),'forecast winner');
        const picked=forecasts[s.choice-1];
        assert(s.command.every((v,j)=>v===Math.fround(picked.samples[18+j])),'winner command');
        for(const f of forecasts){
          const {samples,q,score,n,fell}=f;
          const force=check&&s.steps===1;
          inspected.trials++;inspected.fallen+=Number(fell);
          assert(samples.length===36*n&&n>0&&n<=108&&(fell||n===108),'horizon');
          const common=forecasts[0].samples;
          for(let j=0;j<18;j++)assert(samples[j]===common[j],'initial states');
          assert(samples[0]===0,'centered x');
          const buf=force?new Float64Array(24):null;
          if(force)duplicate.reset();
          let sum=0;
          for(let k=0;k<n;k++){
            const i=k*36,next=i+36,final=k===n-1;
            let cost=0;
            for(let j=0;j<6;j++){
              const raw=samples[i+24+j],delta=samples[i+30+j],u=samples[i+18+j];
              assert(u===Math.max(-1,Math.min(1,raw+delta)),'forecast clipping');
              if(delta!==0){assert(k<8,'nonzero tail');inspected.adjustments++}
              cost+=u*u;
            }
            inspected.previewSteps++;
            const x=final?q[0]:samples[next],z=final?q[1]:samples[next+1],pitch=final?q[2]:samples[next+2];
            assert((z<=.8||z>=2||Math.abs(pitch)>=1)===(final&&fell),'forecast fall');
            sum+=(x-samples[i])/.008+1-.001*cost;
            if(force){
              buf.set(samples.subarray(i,i+24));
              duplicate.advance(buf,false);
              for(let j=0;j<(final?9:18);j++)
                assert(buf[j]===(final?q[j]:samples[next+j]),'independent rewind');
              inspected.forcedSteps++;
            }
          }
          const error=Math.abs((fell?sum-500:sum+8*f.speed)-score);
          assert(error<1e-8,'forecast return '+error);
          inspected.maxScoreError=Math.max(inspected.maxScoreError,error);
          if(force){
            const {mj,model,data}=duplicate;
            mj.mj_fwdPosition(model,data);
            for(const [i,[begin,end]] of segments(q).entries()){
              const g=i+1;
              for(const [j,axis] of [[0,0],[1,2]]){
                const center=data.geom_xpos[3*g+axis];
                const radius=model.geom_size[3*g+1]*data.geom_xmat[9*g+3*axis+2];
                const d=Math.min(Math.max(Math.abs(center+radius-begin[j]),Math.abs(center-radius-end[j])),
                  Math.max(Math.abs(center-radius-begin[j]),Math.abs(center+radius-end[j])));
                assert(d<1e-10,'endpoint '+d);
                inspected.poseError=Math.max(inspected.poseError,d);
              }
            }
          }
        }
      }
      const a=setup();
      runner.reset(seed);
      let stops=0,virtual=0,firstContact=0,firstFlight=0,last=0,firstStrike=0;
      const covered=new Set();
      while(!runner.done){
        let current=0,forecasts=0,steps=0,score=0;
        while(runner.next()){
          const o=runner.ops.at(-1);
          stops++;current++;covered.add(o.line);
          assert(o.owner.startsWith('tick › rollout'),'owner');
          const label=task.lines[o.line];
          if(label.startsWith('action = '))assert(!steps&&engine.stats.moves===last,'control before step');
          if(label.startsWith('obs, reward,')){
            assert(++steps===1&&engine.stats.moves===last+1,'simulation once');
            assert(o.calls.some(c=>c.path.endsWith(' › mj_step')),'physical call');
          }
          if(label.startsWith('score +='))assert(steps===1&&++score===1,'reward');
          if(o.owner.endsWith(' › MPC.score')){
            forecasts++;
            const count=n=>o.calls.filter(c=>c.path.endsWith(' › '+n)).reduce((z,c)=>z+c.n,0);
            const substeps=count('mj_step');
            assert(substeps>0&&substeps<=108&&substeps===count('CPG.act'),'private simulation');
            virtual+=substeps;
          }
        }
        last++;
        const s=task.detail().cpg;
        assert(current>0&&s.steps===last&&last===runner.count,'completed tick');
        assert(steps===1&&score===1&&Math.abs(task.data.time-dt*last)<1e-10,'time');
        assert(s.command.every((q,i)=>q===a.v[(last-1)*6+i]),'motor command');
        assert(!mpc||forecasts===12&&virtual===engine.stats.privateSteps,'forecast count');
        if(mpc)verifyForecasts(s);
        if(s.down.some(Boolean)&&!firstContact)firstContact=last;
        if(s.landing&&!firstStrike)firstStrike=last;
        if(s.air&&!firstFlight)firstFlight=last;
      }
      const closed=sample(a),summary=task.detail().cpg.summary,stats={...engine.stats};
      assert(summary.steps===runner.count&&runner.count===a.count,'terminal count');
      const result={policy:row.policy,trial:row.trial,seed,...summary,stops,virtual,
        candidates:stats.candidates,firstContact,firstStrike,firstFlight,
        coverage:Array.from(covered).sort((i,j)=>i-j),lines:task.lines.length,
        reset:delta(a.reset,row.reset,18).max,actionError:delta(closed.v,v,6),
        stateError:delta(closed.x,x,18),ctrl:await digest(closed.v),state:await digest(closed.x)};
      if(mpc){
        assert(inspected.previewSteps===virtual&&inspected.trials===stats.candidates,'forecast count');
        result.inspection=inspected;
        if(duplicate){duplicate.data.delete();duplicate.model.delete()}
      }
      if(!mpc||check){
        const b=setup();
        const unmodified=engine.reference(name,seed);
        const plain=sample(b);
        assert(await digest(plain.x)===result.state&&await digest(plain.v)===result.ctrl&&
          JSON.stringify(unmodified)===JSON.stringify(summary),'probe intervention');
        result.reference=true;
        const states=new Float64Array(n*18);
        states.set(row.reset);
        states.set(x.subarray(0,(n-1)*18),18);
        const controls=engine.controls(name,states);
        assert(controls.length===v.length,'same input');
        result.fixedInput=delta(controls,v,6);
      }
      engine.watch(null);
      // Force the same initial state and identical native actions. No future
      // observation or native action ever enters the closed-loop run above.
      const buf=new Float64Array(24),forced=new Float64Array(x.length);
      buf.set(row.reset);
      engine.live.start(buf);
      for(let i=0;i<n;i++){
        buf.set(v.subarray(6*i,6*i+6),18);
        engine.live.advance(buf,true);
        forced.set(buf.subarray(0,18),18*i);
      }
      result.fixedAction=delta(forced,x,18);
      return result;
    };
    return engine.metadata;
  });
  for(const row of todo){
    const witness=readFileSync(join(dir,'runs',key(row)+'.bin')).toString('base64');
    const data=await page.evaluate(([row,bytes])=>runTrial(row,bytes),[row,witness]);
    assert.equal(key(row),key(data));
    const record={...data,chrome:browser.version(),...version};
    appendFileSync(out,JSON.stringify(record)+'\n');
    console.log(key(row),row.score.toFixed(2),data.score.toFixed(2),data.steps,data.fell,
      data.actionError.max,data.virtual,Math.round((performance.now()-started)/1000));
  }
}finally{await browser.close()}
