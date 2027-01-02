// Deterministic case list for the public Go experiment and controls.
export function trials(){
  const runs=new Map();
  function add(Seed,Revision=62,Heading='perturb75',Degrade='nominal'){
    const q={Seed,Revision,Heading,Degrade};
    const k=key(q);
    if (!runs.has(k))runs.set(k,q);
  }
  for(const i of [210,201,204,281,254,200,222,229,205,275]){
    for(const r of [62,39,45,50,57,61])add(i,r,'uniform');
  }
  for(const i of [0,2,1,6,5,4,3,7,8,9]){
    for(const r of [62,57])for(const h of ['standing','crossing'])add(i,r,h);
    add(i,62,'loop');
  }
  for(const i of [1,4,12])for(const d of conditions)add(i,62,'perturb75',d);
  for(let i=0;i<20;i++)for(const h of ['standing','crossing','loop'])add(i,62,h);
  for(let i=200;i<300;i++)for(const h of ['perturb75','uniform'])add(i,62,h);
  for(let i=0;i<100;i++)for(const d of conditions)add(i,62,'perturb75',d);
  for(let i=0;i<100;i++)add(i,62,'uniform');
  return [...runs.values()];
}
const conditions=['nominal','drop','offset','mask','noise','combined','steer','other','imu','speed'];
export function key(q){return [q.Revision,q.Heading,q.Degrade,q.Seed].join('-')}

export function describe(q,result,log,hash){
  const last=result.at(-1);
  if(log&&result.reduce((n,r)=>n+r.Frames.length,0)!==log.length)throw Error(key(q)+' missing frame');
  const rows=result.flatMap(r=>r.Frames);
  const first=fn=>rows.findIndex((f,i)=>fn(f,log?.[i].Ops));
  const phase=(s,f)=>s+Number(f.speed_cm_s===0&&Math.abs(f.steer_pwm-150)>38);
  const firstMismatch=log&&rows.reduce((n,f,i)=>{
    const a=log[i].Ops.find(o=>o[0]===962);
    if(!a||!Number.isFinite(a[3]))throw Error(key(q)+' missing pose');
    return Math.max(n,Math.hypot(f.x-a[1],f.y-a[2]));
  },0);
  return {
    case:key(q),route:result.length===1?last.Route:'tour',outcome:last.Outcome,
    legs:result.filter(r=>r.Outcome==='success').length,ticks:rows.length,
    distance_cm:last.EndDistCm,clear_cm:Math.min(...result.map(r=>r.MinClearCm)),
    rotations:rows.reduce(phase,0),reverse:rows.filter(f=>f.speed_cm_s<0).length,
    wait:rows.filter(f=>f.waiting_dynamic).length,first_wait:first(f=>f.waiting_dynamic),
    first_drive:first(f=>f.speed_cm_s>0),first_reverse:first(f=>f.speed_cm_s<0),
    first_crawl:log&&first((f,ops)=>ops.some(o=>o[0]===1478)),
    max_error_cm:firstMismatch,observations:log&&log.reduce((sum,x)=>sum+x.Ops.length,0),
    hash
  };
}
