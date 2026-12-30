// Chrome check in a fresh worker per example. The only inputs to a run are
// the option keys. The reference comparison happens after the worker exits.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');

function verifyWorker(){
  const check=(ok,what)=>{if(!ok)throw Error(what)};
  const sha=async values=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',values)),
    v=>v.toString(16).padStart(2,'0')).join('');
  onmessage=async({data:{root,options}})=>{
    try{
      const [{load},{Runner}]=await Promise.all([import(root+'jepalive/index.js'),import(root+'runner.js')]);
      const run=await load({options,signal:new AbortController().signal});
      const runner=new Runner(run);
      const kinds=Object.keys(run.indices);
      const {data:d,model:m,mj}=run;
      const {renderState:r}=mj;
      const pose=()=>{
        r.qpos.set(d.qpos);r.time=d.time;mj.mj_fwdPosition(m,r);
        check(r.xpos.every((v,i)=>v===d.pos[i])&&r.xmat.every((v,i)=>v===d.rot[i]),'Observer pose differs from physics');
      };
      function ready(){
        const s=runner.state(),p=run.detail().piper;
        check(!s.done&&s.line===-1&&!s.trace.ops.length&&!d.time,'Initial runner state');
        check(!p.stage&&!p.frames&&p.pass===null&&!p.pixels&&!p.cycles.length,'Reset state');
        let blocked=false;
        try{run.result()}catch{blocked=true}
        check(blocked,'Premature grade');
        pose();
      }
      ready();
      // Reset in the middle of Python, including the suspended look() call.
      runner.step();runner.step();
      runner.reset();ready();
      const events={},visits=[],commands=[];
      let steps=0,lines=0,calls=0,paths=0,reads=0,first,normal=0,previousTime=0;
      let prior=d.qpos.slice(),grading=false;
      while(!runner.done){
        runner.step();
        if(runner.done)break;
        const s=runner.state(),p=run.detail().piper,op=s.trace.ops.at(-1),k=kinds[s.line];
        check(k===p.stage&&op.line===s.line&&op.value===s.values[s.line],'Stage / statement mismatch');
        check(++lines<18000&&!grading,'Past final statement');
        events[k]=(events[k]||0)+1;
        for(const {path,n} of op.calls??[]){
          check(path.startsWith('tick › ')&&n>=1,'Unexpected call nesting');
          calls+=n;
          if(path.includes(' › policy.')||path.includes(' › tracking.'))paths+=n;
        }
        if(k==='look'){
          check(p.pixels?.length===320*240*3&&p.frames===++reads,'Missing fresh frame');
          check(Math.abs(p.rgbAt-d.time)<.00001,'Camera timestamp differs from physics');
        }else check(!p.pixels,'Unexpected frame outside look()');
        if(k==='pts'&&!first)first=p.observation;
        if(k==='ctrl'){
          commands.push(...d.ctrl);
          check(op.calls?.some(c=>c.path.endsWith(' › Scene.apply')),'Control call missing');
        }
        if(k==='step'){
          steps++;
          check(Math.abs(d.time-previousTime-.02)<1e-10,'Expected 20 ms');
          const counted=(op.calls??[]).reduce((a,c)=>a+(c.path.endsWith(' › mj_step')?c.n:0),0);
          check(counted===20,'Wrong substep count');
          pose();prior=d.qpos.slice();previousTime=d.time;
        }else check(previousTime===d.time&&prior.every((v,i)=>d.qpos[i]===v),'Physics changed outside step');
        if(k==='judge')visits.push(...p.visits);
        if(k==='verdict')grading=true;
        check(p.tick===steps,'Tick and physics diverged');
        check((p.pass!==null)===grading&&s.readout.some(([name])=>name==='Result')===grading,
          'Grading and final statement differ');
        if(!s.trace.complete)normal++;
      }
      const result=run.result();
      check(runner.count===steps&&events.ctrl===steps&&events.judge===steps,'Control cadence');
      check(grading&&paths&&normal===lines&&events.verdict===1&&events.check===5,'Missing final checks');
      const selection=Object.fromEntries(['look','pts','loc','detect','act','ik','go','stop'].filter(k=>events[k]).map(k=>[k,events[k]]));
      const output={
        verdict:result.pass_trial,steps,first_masks_px:first,line_visits:visits.length,
        line_sha256:await sha(Int16Array.from(visits)),rgb_count:reads,
        rgb_centiseconds_sha256:await sha(Uint16Array.from(result.rgb_times,v=>Math.round(100*v))),
        triggers_s:result.trigger_s,cycles:result.cycles,end:result.end,error:result.error,events:selection,
        controls_sha256:await sha(Float64Array.from(commands)),suspensions:lines,tracked_calls:calls,python_calls:paths
      };
      runner.reset();ready();
      runner.advance(.061,'1');
      check(runner.count===3&&Math.abs(d.time-.06)<1e-10&&runner.state().trace.complete,'Fast advance');
      runner.advance(.54,'trace');
      check(runner.count===3&&!runner.state().trace.complete,'Step after fast advance');
      runner.reset();ready();
      run.dispose();
      postMessage({output,offsets:result.offsets});
    }catch(error){postMessage({error:String(error.stack||error)})}
  };
}

const [base='http://127.0.0.1:4293/',input='reference.jsonl',only]=process.argv.slice(2);
const records=readFileSync(input,'utf8').trim().split('\n').map(s=>JSON.parse(s));
const root=new URL('lab/',base).href;
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(root+'jepalive/scenes.json');
  for(const row of records){
    const {task,seed,revision}=row;
    if(only&&only!==task)continue;
    const options={task,seed,revision};
    const data=await page.evaluate(({root,options,text})=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
      const worker=new Worker(url,{type:'module'});
      const timer=setTimeout(()=>finish(undefined,Error('Verification timed out')),90000);
      function finish(result,error){
        clearTimeout(timer);
        worker.terminate();URL.revokeObjectURL(url);
        if(error)reject(error);else resolve(result);
      }
      worker.onmessage=({data})=>finish(data,data.error&&Error(data.error));
      worker.onerror=e=>finish(undefined,Error(e.message||'Worker error'));
      worker.postMessage({root,options});
    }),{root,options,text:'('+verifyWorker.toString()+')()'});
    assert.deepStrictEqual(data.offsets,row.offsets_mm,'Seed perturbations');
    console.log(JSON.stringify({...row,chrome:data.output}));
  }
}finally{
  await browser.close();
}
