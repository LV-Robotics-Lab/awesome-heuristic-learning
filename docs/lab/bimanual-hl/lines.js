// Locations in 5ef2e551… . Only emit a policy call site when the traced
// caller really entered its callee. An earlier short-circuit emits nothing.
export const folders={r13:'hl/policy',r12:'releases/release_r12',v1:'releases/release_sim_v1'};
const table={
  r13:[49,65,73,78,79,89,226,384,429,436,568],
  r12:[48,64,72,77,78,88,225,380,422,429,572],
  v1: [45,61,69,70,73,81,0,250,284,291,426]
};
const arena='hl/arena.py',body='sim/lid_scene.py',audit='hl/scripts/verify_provenance.py',referee='hl/referee.py';
export function protocol(version,record){
  const folder=folders[version],policy=folder+'/policy.py';
  const [fault,stale,reply,estimate,select,send,wrist,brace,engage,pull,proof]=table[version];
  const rows=record?{
    restore:[audit,547],policy:[audit,554]
  }:{reset:[arena,1405],policy:[arena,1407]};
  Object.assign(rows,{
    fault:[policy,fault,'fault'], stale:[policy,stale],reply:[policy,reply,'check_result'],
    estimate:[policy,estimate,'update'],select:[policy,select],...(wrist?{wrist:[policy,wrist,'metal_wrist_offset']}:{}),
    brace:[policy,brace,'qualify_pin'],engage:[policy,engage,'classify_latch'],pull:[policy,pull,'classify_latch'],
    proof:[policy,proof,'rack_proof'],missing:[policy,proof+1],
    halt:[policy,version==='v1'?75:version==='r12'?82:83],send:[policy,send]
  });
  if(record)Object.assign(rows,{exact:[audit,567],chain:[audit,573],verified:[audit,610]});
  else{
    Object.assign(rows,{
      preview:[arena,1102,'_resolve_target_joints'],preflight:[arena,1103,'_plan_and_check_path'],
      target:[arena,1241,'_resolve_target_joints'],path:[arena,1242,'_plan_and_check_path'],
      check:[arena,1115],capture:[arena,803,'render_camera'],wait:[arena,1127],
      grip:[arena,1204],move:[arena,1282],settle:[arena,1296],stop:[arena,1089],
      drive:[arena,790,'command'],slip:[body,865,'update'],physics:[body,866,'mj_step'],
      audit:[arena,793,'check_after_step'],ack:[arena,1408],
      open:[referee,269],safe:[referee,279],evidence:[referee,303],passed:[referee,321],
      verdict:[arena,1409]
    });
    if(version==='v1')rows.error=[folder+'/primitives.py',77];
  }
  return Object.fromEntries(Object.entries(rows).map(([key,[file,line,fn]],i)=>
    [key,{key,file,line,fn,pos:i+1}]));
}

export function stops(e,program){
  const trace=e.trace??[],out=[];
  const slots=new Map();
  const cycle=e.n+(e.kind==='error'?1:0)||e.report?.steps_replayed||0;
  const owner=e.kind==='record'||e.kind==='verified'?'verify_trial_provenance':'run_episode';
  function add(key,item,related=item){
    const dest=program[key];
    if(!dest)throw Error('Unexpected checkpoint '+key);
    const scope=related?.stack.join(' › ');
    const event={pos:dest.pos,key,cycle,kind:e.kind,phase:e.phase,
      owner:scope||owner,calls:[],values:item?.values,entries:[]};
    if(item&&!slots.has(item))slots.set(item,event);
    out.push(event);
    return event;
  }
  function match(key){
    if(!program[key])return;
    const {file,line,fn}=program[key];
    const t=trace.find(x=>x.name===fn&&x.caller[0]===file&&x.caller[1]===line);
    if(t)add(key,t);
    return t;
  }
  if(e.kind==='record'||e.kind==='policy'||e.kind==='error'){
    if(e.kind==='record')add('restore');
    const act=trace.find(x=>x.name==='act'&&x.file===program.send.file);
    add('policy',act);
    match('fault');
    match('reply');
    match('estimate');
    if(act?.lines.includes(program.select.line))add('select',act);
    for(const key of ['wrist','brace','engage','pull','proof'])match(key);
    const missing=trace.find(x=>x.file===program.missing.file&&x.lines.includes(program.missing.line));
    if(missing)add('missing',missing);
    if(act?.lines.includes(program.halt.line))add('halt',act);
    if(e.kind==='error')add('error');
    else if(act?.lines.includes(program.stale.line))add('stale',act);
    else if(act?.lines.includes(program.send.line))add('send',act);
    if(e.kind==='record'){add('exact');add('chain')}
  }else if(e.kind==='motion'){
    const step=Object.values(program).find(s=>s.file===arena&&s.line===e.line);
    if(!step)throw Error('Missing step line '+e.line);
    match('target');match('path');
    add(step.key,null,trace.find(x=>x.name==='_physics_step'));
    for(const k of ['drive','slip','physics','audit'])match(k);
    if(!out.some(x=>x.key==='physics'))throw Error('Missing live MuJoCo call');
  }else if(e.kind==='ack'){
    match('preview');match('preflight');match('target');match('path');
    if(e.returnLine===1115)add('check',null,trace.find(x=>x.name==='step'));
    match('capture');
    add('ack');
  }else if(e.kind==='verdict'){
    const evaluate=trace.find(x=>x.file===referee&&x.name==='evaluate');
    for(const k of ['open','safe','evidence','passed']){
      if(!evaluate?.lines.includes(program[k].line))throw Error('Missing adjudication branch '+k);
      add(k,evaluate);
    }
    add('verdict');
  }else add(e.kind);
  const head=out[0],tail=out.at(-1);
  head.packet=e;
  // A trace item is assigned once. A repeated caller in inspected source
  // rows does not represent a second execution of the caller. Nested calls
  // go under the nearest traced ancestor that has a checkpoint here.
  let current=head;
  for(const [i,t] of trace.entries()){
    const path=t.stack.join(' › ');
    if(!path)continue;
    if(slots.has(t))current=slots.get(t);
    const where=slots.get(t)||out.filter(x=>path.startsWith(x.owner+' › '))
      .sort((a,b)=>b.owner.length-a.owner.length)[0]||current;
    where.entries.push(i);
    where.calls.push({path,n:t.n});
  }
  tail.yieldFrame=e.kind==='motion'||e.kind==='reset';
  tail.cycleEnd=e.kind==='record'||e.kind==='ack'||e.last;
  tail.last=e.last;
  return out;
}
