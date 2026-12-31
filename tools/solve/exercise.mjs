// Exercise the same task, CallLog and Runner in Node and a browser module worker.
// The execution path receives no trials file or expected outputs.
import {alignment} from './alignment.mjs';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/solve/index.js';
import {cases,settings} from '../../docs/lab/solve/cases.js';
import {solverMath as Math,mathMode} from '../../docs/lab/solve/trig.js';
import {explain} from '../../docs/lab/solve/notes.js';
import {solved,rotate,turns,countFaces} from '../../docs/lab/solve/original/facelets.js';

function check(ok,message){if(!ok)throw Error(message)}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const called=(op,leaf,n)=>op.calls?.some(c=>c.path.endsWith(' › '+leaf)&&(n===undefined||n===c.n));
const zero=x=>x===0;
const list=v=>Array.from(v,x=>x.toFixed(3)).join(', ');

function scene(mj,task){
  const render=new mj.MjData(task.model);
  return {
    frame(){
      render.qpos.set(task.data.qpos);
      render.time=task.data.time;
      mj.mj_fwdPosition(task.model,render);
      const s=task.detail();
      check(s.angles.every((v,i)=>v===render.qpos[i+23]&&v-s.targets[i]===s.offsets[i]),'hinge readback');
      check(render.xpos.every(Number.isFinite)&&render.xmat.every(Number.isFinite),'visual pose');
      return s;
    },
    dispose(){render.delete()}
  };
}

function resetCheck(mj,task,runner){
  // Reset midway through planning, midway through a physics tick and after play.
  const initial=task.data.qpos.slice(),read=()=>Array.from(task.data.qpos);
  let render=scene(mj,task);
  const reset=()=>{
    runner.reset();
    render.dispose();
    render=scene(mj,task);
    const s=render.frame();
    check(task.data.time===0&&s.progress===0&&!s.score&&!s.piperStep&&!runner.sequence,'reset state');
    check(initial.every((x,i)=>x===task.data.qpos[i]),'reset pose');
  };
  try{
    runner.step();
    check(task.data.time===0&&runner.ops.at(-1).owner.endsWith(' › solve'),'first search');
    reset();
    while(!task.checkpoint()&&!runner.done)runner.step();
    check(task.checkpoint()&&!runner.done&&!runner.completed,'turn reached');
    const current=render.frame();
    check(current.move&&current.active>=0&&current.phase==='turn','checkpoint state');
    const paused=read();
    runner.advance(.01,'trace');
    check(same(read(),paused),'trace pause');
    runner.step();
    check(same(read(),paused)&&runner.ops.at(-1).owner.endsWith(' › policy.step'),'feedback before write');
    reset();
    runner.advance(.014,'1');
    check(runner.count===7&&runner.completed&&render.frame().piperStep===7,'play');
    reset();
    check(!task.step()&&render.frame().piperStep===1,'one complete step');
    reset();
  }finally{render.dispose()}
}

function one(mj,task,spec,stats,coverage){
  const runner=new Runner(task),zh=spec.layout%2===0;
  const {keys,lines}=explain(spec,(en,cn)=>zh?cn:en);
  const keysByLine=Array.from(keys.keys());
  check(same(task.lines,lines)&&task.guide.notes.length===lines.length,'line map');
  check(task.guide.notes.every(v=>/\p{Script=Han}/u.test(v)===zh),'translated guide');
  check(task.raw.includes('export class SolveCell')&&task.source.endsWith('/src/solve-cell.js'),'source');
  if(spec.layout===1)resetCheck(mj,task,runner);
  const render=scene(mj,task);
  try{
    const {data:d,model}=task;
    check(model.nu===14&&model.nq===29&&model.neq===2&&model.nbody===26&&task.dt===.002,'physical model');
    const start=[...d.xpos.slice(57,60),Math.atan2(d.xmat[174],d.xmat[171])];
    const s0=render.frame(),events=[];
    let expected=spec.mix?solved:s0.scramble.reduce(rotate,solved);
    check(s0.stickers===expected&&s0.uniform===countFaces(expected),'initial facelets');
    check(!s0.progress&&!s0.score&&s0.total===s0.mix,'no stored solution');
    const audit=spec.layout===1||spec.layout===27;
    let steps=0,queries=0,writes=0,faults=0,searches=0,seals=0,last=0,prior=d.qpos.slice(),feedback;
    while(!runner.done){
      while(runner.next()){
        const op=runner.ops.at(-1),id=keysByLine[op.line];
        check(op.line===runner.event.line&&id&&op.owner,'line mismatch');
        coverage.add(id);
        stats.traceOperations++;
        if(id==='physics'){
          steps++;
          check(d.time>last&&Math.abs(d.time-.002*steps)<1e-8,'time advance');
          check(writes===steps&&queries===steps&&called(op,'mj_step',1),'step after motor write');
          last=d.time;
          if(audit)prior.set(d.qpos);
        }else{
          check(d.time===last,'time advanced outside physics');
          if(audit)check(d.qpos.every((v,i)=>prior[i]===v),'pose changed outside physics');
        }
        if(id==='observe'){
          queries++;
          check(called(op,'qpos.slice')&&called(op,'qvel.slice'),'sensor copies');
        }
        if(id==='feedback'){
          check(op.owner==='tick › SolveCell.advance › policy.step'&&called(op,'ctrl.push',14),'controller stack');
          feedback=op.value;
        }
        if(id==='write'){
          writes++;
          check(called(op,'ctrl.set')&&feedback&&writes===queries,'actuation order');
          if(audit)check(op.value===feedback&&op.value===list(d.ctrl),'applied command');
          if(spec.fault==='wrist')check(d.ctrl[12]===0,'wrist control');
          if(spec.fault==='open')check(d.ctrl[13]===.035,'gripper control');
          feedback=null;
        }
        if(id==='blind'||id==='wrist'||id==='open'){
          check(spec.fault===id,'wrong fault branch');
          faults++;
        }
        if(id==='top'||id==='side'){
          check(op.owner==='tick › SolveCell.advance › policy.step › plan','planner stack');
          check(called(op,id==='top'?'wrist':'sidePickup'),'pickup calls');
        }
        if(id==='search'){
          const s=task.detail();
          searches++;
          check(op.owner.endsWith(' › solve')&&called(op,'side',2)&&s.searching,'BFS start');
          check(spec.mix?s.progress===s.mix&&s.rest>=50&&s.phase==='reset'&&s.table:steps===0,'BFS timing');
          check(op.value.replaceAll(' ','')===expected,'searched observed stickers');
        }
        if(id==='join'||id==='expand')check(called(op,'rotate'),'BFS expansion');
        if(id==='load'){
          stats.contactChecks++;
          check(steps%5===0||runner.task.detail().phase==='done','load cadence');
          if(audit){
            const s=task.detail();
            check(s.contactStep===steps&&op.value.startsWith(s.hands.toString(2).padStart(4,'0')),'contact mask');
          }
        }
        if(id==='accept'){
          const s=render.frame(),e=s.lastTurn,goal=-turns(e.move)*Math.PI/2;
          check(s.phase==='check'&&s.active>=0&&s.table===false&&s.hands===15,'loaded acceptance');
          check(e.time===d.time&&e.contact>=250&&e.contact===s.held&&e.travel===s.travel,'contact duration');
          check(Math.abs(e.angle-goal)<.022&&Math.abs(e.travel-goal)<.05*Math.abs(goal),'angular gates');
          check(s.move===e.move&&s.delta===goal&&called(op,'rotate',1),'turn identity');
          expected=rotate(expected,e.move);
          events.push(e);
          check(s.stickers===expected&&events.length===s.progress,'visual acceptance');
          if(events.length===s.mix)check(expected===s.scramble.reduce(rotate,solved),'robot scramble');
        }
        if(id==='verdict'){
          seals++;
          check(called(op,'score')&&task.detail().score.seconds===d.time,'score stack');
        }
      }
      check(steps===runner.count&&d.xfrc_applied.every(zero)&&d.qfrc_applied.every(zero),'no external forces');
      if(steps%47===0){
        const s=render.frame();
        check(s.piperStep===steps&&s.stickers===expected&&s.progress===events.length,'frame sync');
        check(runner.state().trace.complete,'completed tick');
        stats.displaySamples++;
      }
    }
    stats.physicsSteps+=steps;
    const s=render.frame(),r=s.score;
    check(steps===queries&&steps===writes&&searches===1&&seals===1,'final counts');
    check(faults===(spec.fault?steps:0),'fault frequency');
    if(spec.fault)check(!r.passed&&!events.length&&s.uniform<6,'negative control');
    else{
      check(r.passed&&s.stickers===solved&&s.uniform===6,'solved');
      check(s.rest>=150&&s.faceError<2&&d.qpos[6]>.033&&d.qpos[14]>.033&&!s.status.some(Boolean),'release');
      check(Math.abs(d.qpos[18]-.03)<.001,'table height');
    }
    return {seed:spec.seed,length:spec.depth,mode:s.mix?'robot scramble':'scrambled',start,
      scramble:s.scramble,solution:s.moves.slice(s.mix),completed:events.length,turns:events,
      seconds:r.seconds,settled:r.settled,maxReleaseErrorDeg:r.maxReleaseErrorDeg,faces:s.uniform,
      success:r.passed,reason:r.reason||null,fault:spec.fault};
  }finally{render.dispose()}
}

export async function exercise(progress=()=>{}){
  const rows=[],coverage=new Set(),stats={physicsSteps:0,traceOperations:0,contactChecks:0,displaySamples:0};
  let mj;
  for(const spec of cases){
    const options=settings(new URLSearchParams('task=shuffle&layout='+spec.layout));
    check(same(options,spec),'layout lookup');
    const task=await load({mj,zh:spec.layout%2===0,options,signal:new AbortController().signal});
    mj=task.mj;
    try{
      rows.push(one(mj,task,spec,stats,coverage));
      progress('trial '+spec.layout);
    }catch(e){throw Error('Trial '+spec.layout+' — '+e.message,{cause:e})}
    finally{task.destroy()}
  }
  for(const key of ['blind','wrist','open','top','side','roll','twist','join','expand','slip','settle'])
    check(coverage.has(key),'unvisited '+key);
  const good=rows.filter(r=>r.success);
  const summary={passed:good.length,negativeControls:rows.length-good.length,
    turns:good.reduce((n,r)=>n+r.completed,0),worstReleaseErrorDeg:Math.max(...good.map(r=>r.maxReleaseErrorDeg))};
  // Match the seed interface to the corresponding published direct and mixed
  // starts. Keep this check separate from the 53 results and their step counts.
  for(const n of [27,28]){
    const {seed,depth,mix}=cases[n-1];
    const options=settings(new URLSearchParams({task:'shuffle',seed,depth,mix:Number(mix)}));
    check(options.layout===0,'custom layout');
    const task=await load({mj,zh:true,options,signal:new AbortController().signal});
    const counts={physicsSteps:0,traceOperations:0,contactChecks:0,displaySamples:0};
    try{
      check(same(one(mj,task,options,counts,new Set()),rows[n-1]),'custom start '+n);
    }finally{task.destroy()}
  }
  progress('alignment');
  return {mathMode,trials:{summary,rows},alignment:alignment(mj),stats:{...stats,operations:[...coverage].sort()}};
}
