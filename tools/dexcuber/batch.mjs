// Usage: node tools/dexcuber/batch.mjs URL "flick ua ub" > examples.jsonl
// Pass "all" to use all 160 published scrambles, and "compare" to also run
// the original worker loop on the same physics instance after each trial.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4216/',select='flick',option]=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const p=await browser.newPage();
  p.on('pageerror',err=>console.error(err.message));
  await p.goto(base+'lab/dexcuber/worker.txt');
  const cases=await p.evaluate(async({select,option})=>{
    const [{world},{load},{Runner},{trials},{setup,quarter}]=await Promise.all(
      ['./world.js','./index.js','../runner.js','./scrambles.js','./input.js'].map(path=>import(path)));
    const engine=await world();
    let ref;
    if(option==='compare'){
      // Keep the author's steps intact. Substitute the already verified
      // resources, skip wall-clock sleeping, and observe the final state.
      const src=engine.raw;
      const inScope=['m','model','meta','rows','coeff','tables','planner','observer'];
      const refs=src.slice(0,src.indexOf('let m,model')).replace('"solver-table"','"./planner.mjs"')
        .replaceAll('from "./','from "'+new URL('.',location).href);
      const solve=src.slice(src.indexOf('async function solve('),src.indexOf('self.onmessage='))
        .replace('if(spare>.6)','if(false)').replace('audit?.free();','capture(d);audit?.free();');
      const blob=URL.createObjectURL(new Blob([refs,
        'export async function run(engine,state,mode){const {'+inScope.join(',')+'}=engine;let end,q;const now=()=>0,emit=(type,x)=>{if(type==="done")end=x},capture=d=>q=Array.from(d.qpos);',
        solve,'await solve(state,mode);return {end,q}}'],{type:'text/javascript'}));
      ref=(await import(blob)).run;
      URL.revokeObjectURL(blob);
    }
    window.check=async value=>{
      const [scramble,plan]=value.split('@');
      const before=performance.now();
      const task=await load({options:{scramble,plan},engine}),run=new Runner(task);
      const seen=new Set(),overflow=[];
      let ticks=0,events=0;
      while(!run.done){
        const t=task.data.time;
        if(run.next()){
          const line=run.event.line;
          seen.add(line);events++;
          if(line===6)ticks++;
          if(!run.log.calls||(line===6)!==(task.data.time>t))overflow.push([ticks,line]);
        }
      }
      const {report,turns,stepCount}=task.detail();
      const result={value,ticks,turns:turns.length,pass:report.ok,verified:report.verified,issues:report.issues,
        stable:report.settled_ms,events,lines:[...seen].sort((a,b)=>a-b),errors:overflow.length,
        ms:Math.round(performance.now()-before)};
      if(!report||ticks!==stepCount||overflow.length||ticks>150000)throw Error(JSON.stringify(result));
      if(ref){
        const state=engine.planner.apply(engine.tables.solved,quarter(setup(scramble).word));
        const {end,q}=await ref(engine,state,plan==='lookahead'?'lookahead':'human');
        const {t,...audit}=end;
        result.audit=report;
        result.match=JSON.stringify(audit)===JSON.stringify(report);
        result.maxDiff=Math.max(...q.map((v,i)=>Math.abs(v-task.data.qpos[i])));
      }
      task.free();
      return result;
    };
    return select==='all'?trials.map(([seed])=>String(seed)):select.split(' ').filter(Boolean);
  },{select,option});
  for(const name of cases){
    const row=await p.evaluate(v=>window.check(v),name);
    console.log(JSON.stringify(row));
    if(option==='compare'){assert.equal(row.match,true);assert.equal(row.maxDiff,0)}
  }
}finally{await browser.close()}
