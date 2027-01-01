// Time is selected by the C++ probe cursor, not by the video clock.
// A forecast changes the overlays. Only a Flight::step event moves an aircraft.
export const empty=new Float32Array();
export function stops(view,code){
  const e=view.events;
  const ops=[];
  for(let j=0;j<e.length;j+=8){
    const id=e[j],def=code.events[id];
    ops.push({id,def,key:def.key,v:e.subarray(j+1,j+5),actor:e[j+5],step:e[j+6],cases:e[j+7]});
  }
  return ops;
}
const initialTarget=f=>new Float32Array([f[12],f[13],f[14],0,0,0,1,0]);
function poseOf(a,start){return a.subarray(start,start+8)}
export function project(packet,ops,index){
  const {view:v,path,seen,cfg}=packet;
  const {frame:f,before:b,steps:s,inputs,t}=v;
  const i=Math.min(index,ops.length-1),e=ops[i];
  const complete=i===ops.length-1;
  const events=ops.slice(0,i+1);
  const last={},first={};
  for(let k=0;k<=i;k++){
    const a=ops[k];
    if(!a.actor){last[a.key]=a;first[a.key]??=a}
  }
  const tracking=cfg.task===1,explore=cfg.task===3,nav=cfg.task===0;
  const n=e?.step||0;
  let pose=b.subarray(0,8),target=v.initial||initialTarget(b),elapsed=0;
  const set=[null,null],cmd=[null,null],motor=v.startRPM.slice(),actors=[0,0];
  if(tracking&&inputs[0]===1){
    target=new Float32Array([...inputs.subarray(2,5),...inputs.subarray(14,18),Math.hypot(...inputs.subarray(5,8))]);
  }
  let control=0;
  for(const a of events){
    if(a.key==='setpoint'){
      set[a.actor]=inputs.subarray(29*control,29*control+29);control++;
    }
    if(a.key==='mix')cmd[a.actor]=a.v;
  }
  for(let k=0;k<17*n;k+=17){
    const actor=s[k];
    if(actor)target=poseOf(s,k+1);else pose=poseOf(s,k+1);
    motor[actor]=s.subarray(k+13,k+17);
    actors[actor]++;
  }
  // The evader computes its tape first. While the follower is integrating,
  // use the evader sample from the very same substep for the scene.
  if(tracking&&!e?.actor&&!complete&&actors[1]&&inputs[0]===1){
    target=actors[0]?poseOf(s,17*(actors[0]-1)+1):
      new Float32Array([...inputs.subarray(2,5),...inputs.subarray(14,18),Math.hypot(...inputs.subarray(5,8))]);
  }
  if(complete)pose=f.subarray(0,8);
  const actor=e?.actor||0;
  elapsed=actors[actor]*.002;
  const time=complete?f[8]:b[8]+elapsed;
  const current=complete?f:b;
  const nowScan=nav?(last.scan||last.grid||last.image):tracking?last.localMap:last.rays;
  const camera=last.sight||complete?last.detect||complete?v.camera:
    {tick:t,values:last.sight.v}:v.prevCamera;
  const sensor=last.image&&!last.obstacles&&v.walls?.length?{...v.sensor,raw:v.walls,background:true}:
    nowScan||complete?v.sensor:v.prior;
  const count=e?.cases||0;
  let leader=-1;
  for(let j=0;j<count;j++)if(v.cost[j*5+4])leader=j;
  const chosen=leader===-1?null:v.cost.subarray(leader*5,leader*5+5);
  const tracks=nav?(last.remember||last.track?v.tracks:
    last.circle&&cfg.policy===0&&!cfg.perf?v.tracks.subarray(0,events.filter(a=>a.key==='circle').length*6):empty):empty;
  const sight=tracking?v.aux.subarray(0,events.filter(a=>a.key==='sightline').length*6):empty;
  const estimate=tracking&&last.estimatePos?v.track.subarray(6,9):null;
  const next=tracking&&last.lookahead?v.track.subarray(9,12):null;
  const tickNumber=Math.max(0,t-1),transit=nav?b[19]:0;
  let movers=empty;
  if(transit){
    movers=new Float32Array(2*transit);
    for(let m=0;m<transit;m++){
      const start=20+m*4;
      if(!actors[0])movers.set(b.subarray(start,start+2),2*m);
      else if(complete)movers.set(f.subarray(start,start+2),2*m);
      else if(v.track.length>=actors[0]*2*transit){
        const offset=2*((actors[0]-1)*transit+m);
        movers.set(v.track.subarray(offset,offset+2),2*m);
      }
      else throw Error('Missing patrol sample');
    }
  }
  let metric=nav?Math.hypot(f[12]-pose[0],f[13]-pose[1],f[14]-pose[2]):
    last.threshold?last.threshold.v[2]:last.visible?100*last.visible.v[0]/last.visible.v[1]:t||complete?current[15]:0;
  const aim=explore?(last.aim||complete?v.goal:v.prevGoal):null;
  const maxSeen=complete||last.threshold?seen.length:v.oldPoints;
  const map=seen.subarray(0,maxSeen);
  const trail=path.subarray(0,6*(complete?t+1:tickNumber+1));
  const route=nav&&(last.lead||last.aim)?v.route:empty;
  const highlighted=nav&&cfg.policy%2===1&&(complete||last.horizon||last.stride)?v.aux:empty;
  const rays=tracking?v.paths.subarray(0,events.filter(a=>a.key==='arc').length*3):empty;
  const status=complete&&v.ended?f[11]||3:0;
  return {v,t,i,ops,e,events,complete,actor,actors,pose,target,current,motor,cmd,set,time,metric,status,
    cfg,last,sensor,tracking,explore,nav,camera,sight,estimate,next,transit,tracks,highlighted,rays,
    count,leader,chosen,aim,movers,route,trail,map};
}
