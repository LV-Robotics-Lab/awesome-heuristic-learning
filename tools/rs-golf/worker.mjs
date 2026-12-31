// Test-only dedicated worker. A live worker never receives native trajectories.
// The second worker compares the completed logs and probes identical inputs.
import {load} from './lab/fetch/golf/index.js';
import {settings} from './lab/fetch/golf/settings.js';
import {Runner} from './lab/runner.js';
import {relative} from './lab/rs-golf/algebra.js';
import {sha} from './lab/vendor/mj330/build.js';

let task,runner,mode,name,split;
function assert(ok,text){if(!ok)throw Error(name+' · '+text)}
const cmp=(a,b,n=a.length,sign=1)=>{
  let err=0;
  for(let j=0;j<n;j++)err=Math.max(err,Math.abs(a[j]-sign*b[j]));
  assert(Number.isFinite(err),'nonfinite comparison');
  return err;
};
const count=(calls,name)=>calls.reduce((n,c)=>n+(c.path.endsWith(' › '+name)?c.n:0),0);

async function open(q){
  mode=q.mode;name=q.name;split=mode==='expand';
  const options=settings(new URLSearchParams({task:name,seed:q.seed,servo:+split}));
  assert(options.legacy&&options.task===name&&options.seed===q.seed&&options.servo===split,'settings');
  task=await load({options,compare:true});
  runner=new Runner(task);
  const {spans}=task.diagnostic;
  const ast=Object.fromEntries(Object.entries(spans).map(([key,[line,a,b]])=>{
    assert(line===1&&a>=0&&b<=task.raw.length&&a<b,key+' span');
    return [key,task.raw.slice(a,b)];
  }));
  return {sha,ast,raw:task.raw,source:task.source};
}

// Check both the suspended Python values and the real 25-fold torque loop.
// Retain only a compact profile, never a scripted frame or action sequence on site.
function checkProfile(keys,ops,spans,accesses){
  const joined=keys.join(' ');
  const countStep=x=>keys.filter(k=>k===x).length;
  const n=split?25:1;
  assert(keys[0]==='flat'&&keys.at(-1)==='success'&&countStep('step')===n&&
    countStep('first')===n&&countStep('torque')===n&&countStep('tail')===+(!split),joined);
  assert(new Set(keys).size===task.lines.length&&keys.length===ops.length,'line coverage');
  const clip=keys.indexOf('clip');
  assert(clip===Object.keys(spans).length+1&&keys[clip-1]==='action','play');
  const all=ops.flatMap(x=>x.calls||[]);
  for(const name of ['mj_step1','run_controller','opspace_matrices','mj_step2','mj_jacSite',
                     'orientation_error','nullspace_torques'])assert(count(all,name)===25,name);
  for(const name of ['clip','set_goal','rotateDelta','format_action','_get_observations','_check_success'])
    assert(count(all,name)===1,name);
  assert(count(all,'min')===+!!spans.cap&&count(all,'relative_pose')===+!!spans.cap,'foreign calls');
  return ops.map(({owner,calls,line},i)=>{
    const key=keys[i];
    assert(owner===(i>0&&i<clip?'tick › play':i>clip?'tick › env.step':'tick'),owner);
    if(!split)assert(line===i,'readable ordering '+joined);
    const groups={};
    for(const c of calls||[])groups[c.path]=(groups[c.path]||0)+c.n;
    const reads=accesses[i];
    assert((groups['tick › play › ndarray.__getitem__']||0)===reads.length,'observation reads');
    return {key,line,owner,...(reads.length?{reads}:{}),...(calls?{groups}:{})};
  });
}

function live(seed){
  runner.reset({seed});
  const {nq,nv}=task.model,{spans,inspect}=task.diagnostic;
  const no=inspect().o.length,n=no+14+nq+nv+21;
  const a=new Float64Array(500*n),choices=[];
  let profile,visits=0,i=0;
  while(!runner.done){
    const keys=[],accesses=[],k=i*n;
    a.set(task.data.qpos,k+no+14);a.set(task.data.qvel,k+no+14+nq);
    while(runner.next()){
      const s=inspect();
      keys.push(s.key);accesses.push(s.reads);visits++;
      if(s.at)assert(spans[s.key]?.[1]===s.at.span[0]&&spans[s.key][2]===s.at.span[1],'active span');
      if(s.key==='torque'&&s.sub===0){
        const arm=task.diagnostic.sim.arm;
        a.set(arm.goal,k+n-21);a.set(arm.orientation,k+n-18);a.set(task.data.ctrl,k+n-9);
      }
    }
    if(!i)profile=checkProfile(keys,runner.ops,spans,accesses);
    else assert(keys.length===profile.length&&runner.ops.every((op,j)=>op.line===profile[j].line&&
      keys[j]===profile[j].key&&op.owner===profile[j].owner),'trace drift');
    const {input,raw,action,history,clock,sub,reading,measured}=inspect();
    choices.push([!!measured.high?.[0],!!measured.release?.[0]]);
    assert(history.length===25&&sub===25&&clock===i+1&&clock===runner.count&&
      !!(reading.success||clock===500)===runner.done,'step clocks');
    a.set(input,k);a.set(raw,k+no);a.set(action,k+no+7);
    i++;
  }
  assert(Math.abs(task.data.time-i*.05)<1e-10&&runner.done&&runner.completed,'stop');
  const end=task.result();
  assert(end.steps===i&&end.seed===seed&&end.task===name&&end.version==='1.26.4','result');
  assert((choices.findIndex(v=>v[0])+1)===end.firstHigh&&(choices.findIndex(v=>v[1])+1)===end.firstRelease,
         'first true predicate');
  return {profile,end,visits,choices,data:a.slice(0,i*n)};
}

function verify(log,meta,native,inner){
  const {seed,nq,nv,no,result:r}=meta,b=log.end,d=log.data;
  const dim=nq+nv+21,n=no+14+dim,relativeTask=no===23;
  assert(seed===b.seed&&nq===task.model.nq&&nv===task.model.nv&&
    native.length===n*r.steps&&d.length===n*b.steps,'data size');
  const row={task:name,seed,author_ok:+meta.published,native_ok:+r.success,chrome_ok:+b.success,
    native_steps:r.steps,chrome_steps:b.steps,first_grip:b.firstGrip,first_goal:b.firstHigh,
    first_release:b.firstRelease,changes:Math.max(0,b.branches.length-1),fallbacks:b.fallbacks,
    shared:Math.min(r.steps,b.steps),reset_obs:cmp(d,native,no),reset_q:cmp(d.subarray(no+14),native.subarray(no+14),nq+nv),
    first_action:0,diff_action:0,first_mm:0,first_goal_diff:0,first_release_diff:0,
    native_first_goal:0,native_first_release:0,native_changes:0,max_action:0,max_obs:0,max_arm:0,max_torque:0,max_xyz:0,
    same_raw:0,same_clip:0,same_raw_neq:0,same_clip_neq:0,same_goal:0,same_rot:0,same_torque:0,
    same_finger:0,same_rel_xyz:0,same_rel_quat:0,quat_flip:0,inner_steps:inner?25*r.steps:0,
    inner_torque:0,inner_finger:0,inner_grade_diff:0,inner_obs:0,
    operations:log.visits};
  const observe=(key,val)=>row[key]=Math.max(row[key],val);
  const object=relativeTask?16:9;
  for(let i=0;i<row.shared;i++){
    const x=d.subarray(i*n),y=native.subarray(i*n);
    const delta=cmp(x.subarray(no+7),y.subarray(no+7),7);
    if(delta){row.first_action||=i+1;row.diff_action++}
    observe('max_action',delta);
    observe('max_obs',cmp(x,y,no));
    observe('max_arm',cmp(x.subarray(no+14),y.subarray(no+14),7));
    observe('max_torque',cmp(x.subarray(n-9),y.subarray(n-9),7));
    const err=cmp(x.subarray(object),y.subarray(object),3);
    observe('max_xyz',err);
    if(err>=.001)row.first_mm||=i+1;
  }
  const {sim,probe}=task.diagnostic;
  sim.reset(seed);
  const {arm,data:s}=sim;
  let previous=null,high=null;
  for(let i=0;i<r.steps;i++){
    const block=native.subarray(i*n);
    const input=block.subarray(0,no),raw=block.subarray(no,no+7),clipped=block.subarray(no+7,no+14);
    const [got,u,flags]=probe(input),a=cmp(got,raw),c=cmp(u,clipped);
    if(flags.high)row.native_first_goal||=i+1;
    if(flags.release)row.native_first_release||=i+1;
    if(i&&high!==flags.high)row.native_changes++;
    high=flags.high;
    if(i<row.shared){
      const [h,g]=log.choices[i];
      if(h!==!!flags.high)row.first_goal_diff||=i+1;
      if(g!==!!flags.release)row.first_release_diff||=i+1;
    }
    observe('same_raw',a);observe('same_clip',c);row.same_raw_neq+=+(a>0);row.same_clip_neq+=+(c>0);
    if(relativeTask){
      const rel=relative(input,previous);
      observe('same_rel_xyz',cmp(rel,input.subarray(9),3));
      const q=input.subarray(12,16),v=rel.slice(3),pos=cmp(v,q),neg=cmp(v,q,4,-1);
      observe('same_rel_quat',Math.min(pos,neg));row.quat_flip+=+(neg<pos);
      previous=input.slice(16,23);
    }
    for(let j=0;j<(inner?25:1);j++){
      const ref=inner?inner.subarray((i*25+j)*dim):block.subarray(no+14);
      if(inner&&!j)assert(!cmp(ref,block.subarray(no+14),dim),'native inner capture');
      s.qpos.set(ref.subarray(0,nq));s.qvel.set(ref.subarray(nq,nq+nv));sim.step1();
      if(j===0){arm.target(clipped);arm.fingers(clipped[6])}
      arm.control();
      const torque=cmp(s.ctrl,ref.subarray(dim-9),7),finger=cmp(s.ctrl.subarray(7),ref.subarray(dim-2));
      if(!j){
        observe('same_goal',cmp(arm.goal,ref.subarray(dim-21)));
        observe('same_rot',cmp(arm.orientation,ref.subarray(dim-18)));
        observe('same_torque',torque);observe('same_finger',finger);
      }
      if(inner){observe('inner_torque',torque);observe('inner_finger',finger)}
      // step2 integrates qpos but leaves the final step1 body and contact
      // cache intact. Check this pre-integration view on each sampled tick.
      // Leave out o[7:9], whose values are post-integration slide positions.
      if(j===24){
        const read=sim.grade(sim.contacts());
        if(read.success!==(i+1===r.steps&&r.success))row.inner_grade_diff++;
        if(i+1<r.steps){
          const obs=sim.observe(),target=block.subarray(n,n+no);
          let err=cmp(obs,target,7);
          for(let k=9;k<no;k++){
            if(!relativeTask||k<12||k>=16)err=Math.max(err,Math.abs(obs[k]-target[k]));
          }
          if(relativeTask){
            const v=obs.subarray(12,16),q=target.subarray(12,16);
            err=Math.max(err,Math.min(cmp(v,q),cmp(v,q,4,-1)));
          }
          observe('inner_obs',err);
        }
      }
    }
  }
  if((name==='rs-NutAssemblySquare'&&[300000,300097,300098,300099].includes(seed))||r.success!==b.success){
    const tail=(a,steps)=>Array.from(a.subarray((steps-1)*n+object,(steps-1)*n+object+3));
    const peak=(a,steps)=>Math.max(...Array.from({length:steps},(_,i)=>a[i*n+object+2]));
    row.example={
      nativeLastInput:tail(native,r.steps),chromeLastInput:tail(d,b.steps),
      nativePeakInputZ:peak(native,r.steps),chromePeakInputZ:peak(d,b.steps),
      chromeFinal:Array.from(b.final.slice(object,object+3)),judge:b.reading
    };
  }
  return row;
}

async function compare(q){
  const stream=await fetch('./__rs_inputs.f64',{cache:'no-store'});
  assert(stream.ok,'input records');
  const a=new Float64Array(await stream.arrayBuffer());
  let i=0;
  function read(n){i+=n;return a.subarray(i-n,i)}
  const rows=[];
  for(const [j,meta] of q.meta.entries()){
    const {nq,nv,no,result:r,inner}=meta;
    const native=read((no+14+nq+nv+21)*r.steps);
    const extra=inner?read((nq+nv+21)*r.steps*25):null;
    rows.push(verify(q.logs[j],meta,native,extra));
  }
  assert(i===a.length,'native record size');
  return rows;
}

onmessage=async({data:q})=>{
  try{
    if(q.mode)return postMessage(await open(q));
    if(mode==='fixed')return postMessage(await compare(q));
    const y=live(q.seed);
    postMessage(y,[y.data.buffer]);
  }catch(e){postMessage({error:e.stack||String(e)})}
};
