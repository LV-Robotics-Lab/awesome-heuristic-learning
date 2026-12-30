// Intended for a local, no-store HTTP server. The browser receives only the
// simulator, controller and seed. Compare the returned digests outside it.
import {load} from '../../docs/lab/hopper/index.js';
import {Runner} from '../../docs/lab/runner.js';
const check=(condition,why)=>{if(!condition)throw Error(why)};
async function digest(array){
  const raw=await crypto.subtle.digest('SHA-256',array);
  return Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,'0')).join('');
}
function checkTrace(runner,id,t){
  const {trace}=runner.state();
  const duration=id==='r01'?100:115;
  const isPulse=t>=90&&(t+230)%320<duration;
  const lines=id==='r00'?[0,1,2,3,4]:isPulse?[0,1,2,3,4,5,6,10,11,12]:[0,1,2,7,8,9,10,11,12];
  check(trace.complete&&trace.seq===t+1,'Generator did not finish');
  check(trace.ops.map(op=>op.line).join()===lines.join(),'Inactive code on trace');
  const nested=trace.ops.find(op=>op.line===1);
  check(nested.owner==='tick › policy','Missing nested policy call');
  const physics=trace.ops.at(-2).calls;
  check(physics.find(c=>c.path==='tick › mj.mj_step')?.n===4,'Missing physics calls');
  check(trace.ops.at(-1).calls?.[0].path==='tick › scoreStep','Missing score call');
  if(id==='golf'&&isPulse)check(trace.ops.find(op=>op.line===6).calls?.[0].n===3,'Pulse decoding trace');
  if(id==='r00')check(nested.calls?.[0].n===3,'RNG trace');
}
export async function record(id,seeds,scalar=false){
  const task=await load({options:{round:id,seed:seeds[0],scalar}});
  const runner=new Runner(task);
  const {data:d,mj,model}=task,display=mj.renderState;
  const rows=[];
  try{
    check(task.lines.length===task.guide.notes.length,'Guide and code are not aligned');
    check(display.xanchor.length===18&&model.ngeom===5&&model.geomName(4)==='foot_geom','Render assets');
    // Interrupt before reaching physics and reset. No queued action can survive.
    const first=task.metrics().moves;
    runner.step();
    check(task.metrics().moves===first&&d.time===0,'A single line advanced physics');
    for(const seed of seeds){
      runner.reset(seed);
      const full=new Float64Array(1001*18),states=new Float64Array(1001*12);
      const actions=new Float64Array(1001*3),contacts=new Float64Array(1001*2);
      const credited=[];
      let clean=0;
      for(let s=0;s<=1000;s++){
        if(s){
          while(runner.next()){}
          if(seed===seeds[0]||s===91)checkTrace(runner,id,s-1);
        }
        const m=task.metrics();
        check(m.moves===s&&m.seed===seed&&runner.done===(s===1000),'Incorrect step or seed');
        check(m.calls===(s?16:0),'Wrong callback count');
        // Render with detached mjData as in docs/lab/worker.js.
        if(s%3===0||s===1000){
          display.qpos.set(d.qpos);
          display.time=d.time;
          mj.mj_fwdPosition(model,display);
          check(Number.isFinite(display.geom_xpos[14])&&Number.isFinite(display.xanchor[17]),'Invalid pose');
          check(m.calls===mj.calls()&&m.mask===mj.floorMask(),'Display polluted control callback');
        }
        full.set(d.qpos,18*s);
        full.set(d.qvel,18*s+6);
        full.set(d.ctrl,18*s+12);
        full.set([m.clean_flips,m.mask,m.calls],18*s+15);
        states.set(full.subarray(18*s,18*s+12),12*s);
        actions.set(d.ctrl,3*s);
        contacts.set([m.mask,m.calls],2*s);
        if(m.clean_flips!==clean){credited.push(s);clean=m.clean_flips}
      }
      check(Math.abs(d.time-8)<1e-10,'Wrong physical duration');
      const row={...task.metrics(),credited};
      for(const [key,buf] of Object.entries({full,states,actions,contacts}))row[key]=await digest(buf);
      rows.push(row);
    }
    return {rows,accelerated:mj.accelerated};
  }finally{model.delete()}
}
