// Locations in the two verified Python files. A row is recorded only after
// Python executes the corresponding statement. Repeated visits stay separate.
export const lines=[389,395,416,433,78,81,102,114,116,150,158,168,172,175,181,217,228,232,442,466,468,469,472,486,554];
const helpers={416:'mission_command',78:'quat_to_rpy',102:'leg_fk_and_jac',150:'leg_ik_3d',232:'leg_ik_3d',442:'step_policy',469:'mujoco.mj_step',472:'quat_to_rpy'};
const routes=Object.fromEntries(lines.map((line,i)=>{
  const owner=line<300?'run_episode › step_policy':'run_episode',helper=helpers[line];
  return [line,{pos:i+1,owner,calls:helper?[{path:owner+' › '+helper,n:1}]:[]}];
}));
const leg=['FL','FR','RL','RR'];
const fixed=(n,d=2)=>n.toFixed(d);
const triple=(a,b,c)=>[a,b,c].map(x=>fixed(x)).join(' ');
const angle=n=>fixed(n*180/Math.PI,1)+'°';
function readout(line,a,b,c,d){
  switch(line){
    case 389:case 395:return 'Δv '+triple(a,b,c)+' m/s';
    case 416:return fixed(a)+' m/s · '+angle(b);
    case 433:return Math.round(a*1000)+' ms';
    case 78:case 81:case 472:return [a,b,c].map(angle).join(' ');
    case 102:return leg[a]+' '+triple(b,c,d)+' m';
    case 114:return leg[a]+' · '+fixed(b);
    case 150:case 232:return leg[a]+' '+triple(b,c,d)+' rad';
    case 158:return 'vx '+fixed(a)+' · vy '+fixed(b)+' m/s';
    case 168:return fixed(a,3)+' m/s';
    case 172:return fixed(a,3)+' m';
    case 116:case 175:return fixed(a,3)+' rad/s';
    case 181:return fixed(a,3)+' · '+fixed(b)+' Hz';
    case 217:return leg[a]+' '+triple(b,c,d)+' N·m';
    case 228:return leg[a]+' '+fixed(b,3)+' m';
    case 442:return 'FL '+fixed(a,3)+' rad · Kp '+b;
    case 466:return 'FR '+triple(a,b,c)+' N·m';
    case 468:return 'FL '+triple(a,b,c)+' N·m';
    case 469:return fixed(a,3)+' s';
    case 486:return fixed(a,2)+' m · '+fixed(b,3)+' m · '+angle(c);
  }
  throw Error('Missing readout for line '+line);
}

export function* episodes(task,seed){
  const {q,...settings}=task.start(seed);
  const field={seed,...settings,slabs:task.world.slabs()};
  let frame={field,pose:task.world.pose(q),t:0,path:0,drift:0,heading:null,estimated:null,steer:null,pulse:null,yaw:null};
  let cycle=1;
  for(;;){
    const {step,q,rows,result}=task.tick();
    if(result){
      yield {...routes[554],cycle,cycleEnd:true,last:true,frame:{...frame,result}};
      return;
    }
    cycle=Math.floor(step/2)+1;
    for(let i=0;i<rows.length;i++){
      const row=rows[i],[line,a,b,c]=row;
      if(line===389||line===395)frame={...frame,pulse:{t:frame.t,index:line===389?1:2,delta:[a,b,c]}};
      if(line===416)frame={...frame,heading:b,speed:a};
      if(line===433)frame={...frame,age:a};
      if(line===114)frame={...frame,dead:a,estimated:null,steer:null};
      if(line===168)frame={...frame,side:a};
      if(line===172)frame={...frame,estimated:a};
      if(line===116||line===175)frame={...frame,steer:a};
      if(line===466&&!frame.disabled)frame={...frame,disabled:true};
      if(line===469)frame={...frame,t:a,pose:task.world.pose(q)};
      if(line===486)frame={...frame,path:a,drift:b,yaw:c};
      yield {...routes[line],value:readout(...row),cycle,cycleEnd:i===rows.length-1&&step%2===1,frame};
    }
  }
}
