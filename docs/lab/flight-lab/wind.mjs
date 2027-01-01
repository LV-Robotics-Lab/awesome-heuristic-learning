// A paired experiment on the original race. t is the number of completed
// 10 ms ticks, so the first affected integration is tick 101.
export const onset=100, duration=20;
export const strengths=[0,2,-2,5,-5,10,-10];

export function record(rig,course,kind){
  const {state,gates}=rig.begin(course,kind),frames=[state];
  do{rig.tick();frames.push(rig.now());}while(!frames.at(-1)[2]);
  const end=frames.at(-1);
  const gate=frames[Math.min(onset,end[0])][1]%gates.length;
  return {frames,gates,gate,end};
}

export function pulse(base,value){
  if(!strengths.includes(value))throw Error('Unknown crosswind');
  const {frames,gates,gate}=base;
  const yaw=gates[gate][3];
  const x=frames[0][15],y=frames[0][16];
  return {value,x,y,xx:Math.fround(x-value*Math.sin(yaw)),yy:Math.fround(y+value*Math.cos(yaw)),gate};
}
export function weather(rig,air,completed){
  const next=completed===onset?[air.xx,air.yy]:completed===onset+duration?[air.x,air.y]:null;
  if(next)rig.wind(...next);
  return next;
}
export function replay(rig,course,kind,base,air){
  // One physics step per stored command, starting from the same reset state.
  // Reaching the end of a shorter recording is a separate outcome.
  const {state}=rig.begin(course,kind);
  const frames=[state];
  for(let i=1;i<base.frames.length;i++){
    weather(rig,air,i-1);
    const status=rig.replay(base.frames[i].subarray(50,54));
    const frame=rig.now();
    frames.push(frame);
    if(status)break;
  }
  return {frames,end:frames.at(-1)};
}
export function difference(a,b){
  let delta=0;
  for(let j=50;j<=53;j++)delta=Math.max(delta,Math.abs(a[j]-b[j]));
  return delta*50;  // percentage points on the [0,100] throttle scale
}
export function feedback(rig,course,kind,air){
  const {state}=rig.begin(course,kind),frames=[state];
  let verdict;
  do{
    weather(rig,air,frames.length-1);
    verdict=rig.tick();
    frames.push(rig.now());
  }while(!verdict);
  return {frames,end:frames.at(-1)};
}
export function prepare(rig,course,kind,value,copying){
  const base=record(rig,course,kind);
  const air=pulse(base,value);
  const other=(copying?feedback(rig,course,kind,air):replay(rig,course,kind,base,air));
  const angles=[[0,0,0,0]];
  for(let j=1;j<other.frames.length;j++){
    const prev=other.frames[j-1];
    angles.push(angles[j-1].map((a,i)=>(a+[1,-1,-1,1][i]*15*(1+prev[22+i]))%(Math.PI*2)));
  }
  return {base,air,copying,other,angles};
}

// Only reveal the peer up to the inspected point in the main timeline.
// At the instant a trial position is rejected, draw it but never commit it.
export function peer(pair,f){
  const {other,angles}=pair;
  const moment=f.finished?f.at:f.state[0],k=Math.min(moment,other.end[0]);
  const s=other.frames[k],a=other.frames[f.at];
  const old=moment>other.end[0],done=moment>=other.end[0];
  const point=s[55]||s[2]===3?58:6;
  const active=f.finished?f.result:f.state;
  const j=active[55]||active[2]===3?58:6;
  const gap=old?null:Math.hypot(active[j]-s[point],active[j+1]-s[point+1],active[j+2]-s[point+2]);
  return {s,k,point,angles:angles[k],a:a&&f.at?a:null,old,done,gap};
}
