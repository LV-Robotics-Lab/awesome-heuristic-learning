// Controller-only diagnostic. Hold the native arena replies fixed, then
// run both the transport-only and probed versions of the Python program.
// The private MuJoCo prediction and all its renders remain live.
import {launch,worker} from './browser.mjs';
import {witnesses} from './optics.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

async function inspect({base,keys}){
  const [{default:init},reply,{engine},{agent},{input,scene}]=await Promise.all([
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin'),
    import(base+'hlr6/runtime.js'),import(base+'hlr6/session.js'),import(base+'hlr6/trials.js')
  ]);
  const wasmBinary=await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),run=await engine(mj);
  const size=384*384*3;
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),
       x=>x.toString(16).padStart(2,'0')).join('');
  try{
    for(const key of keys){
      const info=input(key),spec=scene(run,{...info,sight:'live',shifted:info.extra});
      const m=mj.MjModel.from_xml_string(spec.xml);
      try{
        const root=base+'r6-diagnostic/'+key+'/';
        const [record,native,rgb]=await Promise.all([
          fetch(root+'record.json').then(r=>r.json()),
          fetch(root+'control.bin').then(r=>r.arrayBuffer()).then(b=>new Float64Array(b)),
          fetch(root+'rgb.bin').then(r=>r.arrayBuffer()).then(b=>new Uint8Array(b))
        ]);
        const {trace,steps}=record;
        if(native.length!==steps*14||rgb.length!==trace.length*size||record.command_sha256!==await digest(native))throw Error('Witness control');
        const frames=trace.map((t,j)=>rgb.subarray(j*size,j*size+size));
        for(const [i,frame] of frames.entries())if(await digest(frame)!==trace[i].sha256)throw Error('Witness RGB');
        const rows=[];
        for(const probe of [false,true]){
          run.py.runPython(probe?'load(True)':'load(False)');
          const controls=new Float64Array(native.length),labels=[];
          const p=agent(run,spec,m,null,{command(u,phase,item){
            controls.set(u,labels.length*14);
            labels.push(phase+item+'\n');
          }});
          let sent=0,events=0;
          p.expose=(...xyz)=>{
            const view=run.views.findIndex(row=>row.every((v,i)=>v/1000===xyz[i]));
            if(trace[sent]?.view!==view||trace[sent]?.tick!==p.steps)throw Error('Different exposure request · '+key+' · '+p.steps);
            return frames[sent++];
          };
          for(let i=0;i<steps;i++)for(const _ of p.step())events++;
          if(sent!==trace.length||steps!==p.steps)throw Error('Incomplete trial · '+key);
          const command=await digest(controls),phase=await digest(new TextEncoder().encode(labels.join('')));
          let max=0,maxRad=0,maxOpening=0,sum=0,first=-1,changed=0;
          for(let i=0;i<controls.length;i++){
            const delta=Math.abs(native[i]-controls[i]);
            if(!Number.isFinite(delta))throw Error('Nonfinite control');
            if(delta!==0){changed++;if(first<0)first=i}
            if(i%7===6)maxOpening=Math.max(maxOpening,delta);
            else maxRad=Math.max(maxRad,delta);
            max=Math.max(max,delta);
            sum+=delta;
          }
          rows.push({probe,command,phase,sameCommand:command===record.command_sha256,samePhase:phase===record.phase_sha256,
                     sent,events,first,changed,max,maxRad,maxOpening,mae:sum/native.length,privateFrames:p.local,batches:p.batches});
        }
        postMessage({case:key,steps,rows});
      }finally{m.delete()}
    }
  }finally{run.dispose()}
}

const [url,path,destination,...which]=process.argv.slice(2);
const base=new URL('lab/',url).href;
const selected=JSON.parse(readFileSync(new URL('sample.json',import.meta.url))).witness;
const {browser,page}=await launch(url);
const results=[];
try{
  await witnesses(page,url,path);
  await page.goto(base+'hlr6/manifest.js');
  await page.exposeFunction('reportRow',row=>{
    const [a,b]=row.rows;
    console.log(row.case,a.events,b.events,a.command===b.command,b.samePhase,b.max);
    assert.equal(a.command,b.command);
    assert.equal(a.phase,b.phase);
    assert.deepEqual(a.batches,b.batches);
    results.push(row);
    writeFileSync(destination,JSON.stringify(results,null,2)+'\n');
  });
  await worker(page,inspect,{base,keys:which.length?which:selected});
}finally{await browser.close()}
