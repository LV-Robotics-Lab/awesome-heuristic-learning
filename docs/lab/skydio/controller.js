// Independent expansion of Randy Chen's X2 feedback equations.
// https://x.com/RandytheReal/status/2138573108189507783
// A generator suspends the actual calculation. No calls are made for skipped branches.
function hundredths(seconds){
  const n=seconds*100;
  const base=Math.floor(n);
  return n-base===.5 ? base+(base%2) : Math.round(n);
}
function event(line,operation,values,phase=null){
  const call={3:' › hundredths › Math.round',16:' › Float64Array.set',17:' › integrate › mj_step'};
  return {line,operation,owner:'control'+(call[line]||''),values,phase};
}
export function* control(d,integrate){
  const [x,y,z,w,i,j,k]=d.qpos;
  yield event(1,'sense › qpos',[x,y,z,w,i,j,k]);
  const [a,b,c,p,q,r]=d.qvel;
  yield event(2,'sense › qvel',[a,b,c,p,q,r]);
  const tick=hundredths(d.time)%300;
  yield event(3,'phase › round',[d.time,tick],tick);
  const coast=tick>=55&&tick<80;
  yield event(4,'phase › coast',[Number(coast)],tick);
  const lift=coast?0:3.25+6*(1-z)-3*c;
  yield event(5,coast?'lift › cut':'lift › altitude',[lift],tick);
  const yaw=r+3*w*k;
  yield event(6,'feedback › yaw',[yaw],tick);
  const roll=4*b+4*y-30*w*i-2*p;
  yield event(7,'feedback › roll',[roll],tick);
  const kick=tick>=40&&tick<55;
  yield event(8,'phase › kick',[Number(kick)],tick);
  let pitch;
  if(kick){
    pitch=9;
    yield event(9,'pitch › kick',[pitch],tick);
  }else if(coast){
    pitch=0;
    yield event(11,'pitch › coast',[pitch],tick);
  }else{
    pitch=-30*w*j-2*q-4*a-4*x;
    yield event(13,'pitch › recover',[pitch],tick);
  }
  const back=[lift-roll+pitch+yaw,lift+roll+pitch-yaw];
  yield event(14,'mix › rear',back,tick);
  const front=[lift+roll-pitch+yaw,lift-roll-pitch-yaw];
  yield event(15,'mix › front',front,tick);
  const request=[...back,...front];
  d.ctrl.set(request);
  yield event(16,'actuators › ctrl',request,tick);
  return event(17,'MuJoCo › mj_step',integrate(),tick);
}
