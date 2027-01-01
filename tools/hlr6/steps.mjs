// Exercise the actual worker-facing task and Runner. Assert at each pause
// which model advanced, which command was applied and which line was executed.
import {launch,worker} from './browser.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const [root,target,...rows]=process.argv.slice(2);
const base=new URL('lab/',root).href;
async function inspect({base,keys}){
  const [{Runner},{default:init},reply,{simulation},{engine},{piper},{input,scene}]=await Promise.all([
    import(base+'runner.js'),import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin'),
    import(base+'hlr6/index.js'),import(base+'hlr6/runtime.js'),import(base+'copula/starts.js'),
    import(base+'hlr6/trials.js')
  ]);
  const wasmBinary=await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),run=await engine(mj,null,input(keys[0]).revision),arms=await piper();
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),
         v=>v.toString(16).padStart(2,'0')).join('');
  for(const key of keys){
    const v=input(key),config=scene(run,{...v,shifted:v.extra,sight:'live'});
    const task=simulation(mj,en=>en,run,config,arms);
    const d=task.data,runner=new Runner(task);
    function check(ok,why){
      if(!ok)throw Error(key+' · '+why+' · '+JSON.stringify(runner.event));
    }
    const raw=task.raw.split('\n'),sites=task.lines.map((x,i)=>x?i+1:null).filter(Boolean);
    check(task.lines.length===275&&sites.length===162&&task.guide.notes.length===275,'source indices');
    check(!d.time&&!task.verdict()&&!task.sampleIndex(),'cold start');
    const early=[];
    for(let pass=0;pass<2;pass++){
      for(let j=0;j<370;j++){
        runner.step();
        const s=task.detail().hlr6;
        const part=JSON.stringify([runner.event,s.model,s.arena,s.views,s.phase,s.solution,s.estimates]);
        if(!pass)early.push(part);
        else check(part===early[j],'reset divergence at '+j);
      }
      runner.reset();
      check(!d.time&&!task.sampleIndex()&&!task.detail().hlr6.corrections,'leftover exposure or state');
    }
    let went=0,cycles=0,actuated=0;
    const count={},delegate=new Set(),helpers=new Set(),controls=new Float64Array(14*(5000+3600*config.goals.length));
    let predicted=0,applied=0,exposures=0,masks=0,focus=null,physical=0,observed=0;
    const trace=[];
    while(!runner.done){
      const before=d.time,k=task.sampleIndex(),ready=task.checkpoint();
      runner.step();
      if(runner.done)break;
      const n=runner.event.line+1;
      count[n]=(count[n]||0)+1;
      const step=runner.ops.at(-1);
      check(step.line===n-1&&step.value===runner.event.value,'operation disconnected');
      if(n<=269){
        check(task.lines[n-1]===raw[n-1].trim(),'program line changed');
        check(step.owner.includes('Policy.step'),'missing executing policy');
      }
      delegate.add(step.owner);
      for(const {path,n:repeat} of step.calls||[]){
        helpers.add(path);
        if(path.endsWith('brain › Arm.step'))went+=repeat;
        if(path.endsWith('brain › mj_step'))cycles+=repeat;
      }
      check((n===272)===(before!==d.time),'wrong arena clock');
      check((n===159)===(k!==task.sampleIndex()),'wrong exposure time');
      if(n===271){controls.set(d.ctrl,14*applied);applied++}
      if(n===260){
        predicted++;
        check(went===predicted&&cycles===predicted,'private call count at prediction');
        check(step.owner.endsWith('Policy.step › brain'),'wrong suspended prediction path');
      }
      if(n===164){
        actuated++;
        check(actuated===applied+1,'commands escaped their batch');
      }
      if(n===272)physical++;
      if(n===159)exposures++;
      if(n===188||n===216)masks++;
      if(task.checkpoint()&&!ready){
        const p=task.detail().hlr6;
        focus={at:n,kind:p.reason,step:p.arena};
      }
      if([48,93,113,159,188,200,216,227,231,266,267].includes(n)||n===260&&predicted%131===0||n===272&&physical%137===0){
        const r=task.detail().hlr6;
        check(r.model===predicted&&r.arena===physical&&r.line===n,'wrong UI clocks or statement');
        check(r.joints.every((value,j)=>value===d.qpos[j]),'display position');
        check(r.targets.every((value,j)=>value===d.ctrl[j]),'display command');
        if(n===159){
          check(r.rgb?.length===442368&&r.stamp===physical,'camera bytes');
          trace.push({tick:physical,view:r.view,sha256:await digest(r.rgb)});
        }
        if(n===188||n===216)check(r.mask?.reduce((a,b)=>a+b,0)===r.area,'region area');
        if(n===227)check(r.render?.length===442368,'predicted image');
        if(n===260)check(Math.abs(run.world.active.d.time-.002*predicted)<1e-8,'private physics');
        observed++;
      }
    }
    const result=task.verdict(),p=task.detail().hlr6;
    check(result&&p.verdict&&p.arena===applied&&physical===applied&&p.model===predicted&&
      task.sampleIndex()===exposures&&count[164]===applied,'missing command or score');
    check(focus&&masks>0&&[...delegate].some(x=>x.endsWith('Arm.ik'))&&
      [...helpers].some(x=>x.endsWith('Arm.fk')),'probe coverage');
    const row={case:key,focus,invocations:{armStep:went,mjStep:cycles,output:actuated},early:early.length,observed,exposures,trace,applied,predicted,
      masks,fixes:p.fixes,batches:p.packets,commands:await digest(controls.subarray(0,14*applied)),result,
      counts:count,owners:Array.from(delegate),calls:Array.from(helpers)};
    postMessage(row);
    runner.clear();
    // The next case shares the loaded Python runtime, but not either MjData.
    task.data.delete();task.model.delete();
  }
  run.dispose();
}
const {browser,page}=await launch(root),reports=[];
try{
  await page.goto(base+'hlr6/manifest.js');
  await page.exposeFunction('reportRow',row=>{
    console.log(row.case,row.result.passed,row.applied,row.predicted,row.observed,row.focus.kind,row.commands.slice(0,10));
    reports.push(row);writeFileSync(target,JSON.stringify(reports,null,2)+'\n');
  });
  const selected=rows.includes('--witness')?JSON.parse(readFileSync(new URL('sample.json',import.meta.url))).witness:
    rows.filter(k=>k!=='--pilot');
  if(!selected.length)selected.push('1-672','1-2','1-4','1-6','1-8','1-0');
  if(rows.includes('--pilot'))selected.push('b-41','p-41','b-205','p-205');
  for(const beta of [true,false]){
    const keys=selected.filter(k=>k.startsWith('b-')===beta);
    if(keys.length)await worker(page,inspect,{base,keys});
  }
}finally{await browser.close()}
