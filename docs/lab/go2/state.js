
// Each value is introduced by a specific completed line. In particular, the
// sensor sample and the post-step base position do not share a timestamp.
export function initial(row){
  return {xyz:row.q.slice(0,7),time:0,velocity:[0,0],mu:row.mu,body:row.body,
    phase:'ready',force:0,controlled:false,stop:null,anchor:null};
}

export function update(previous,event,config){
  const {op,items:a}=event;
  const s={...previous,phase:op};
  switch(op){
    case 'reset':
      s.xyz=a[0].slice(0,7);s.body=event.body;s.time=0;s.mu=a[1];
      break;
    case 'read':
      s.k=a[0];s.sample=a[0]*.004;s.truth=a[1];s.side=a[2];
      s.sensor=['offset','exploratory'].includes(config.test)?null:a[1];
      s.corrected=s.used=s.heading=s.vx=s.vy=s.turn=s.forward=s.left=null;
      s.raw=s.command=s.target=s.blend=s.dq=null;
      s.controlled=false;
      break;
    case 'inject':
      s.sensor=a[0];s.bias=a[1];s.drift=a[2];break;
    case 'save':s.anchor=a[0];break;
    case 'subtract':s.corrected=a[0];s.anchor=a[1];break;
    case 'heading':s.used=a[0];s.heading=a[2];s.controlled=true;break;
    case 'plan':[s.vx,s.vy]=a;break;
    case 'steer':[s.forward,s.left,s.turn]=a;break;
    case 'brake':s.stop=a[0];break;
    case 'ramp':case 'fade':s.blend=a[0];break;
    case 'target':s.target=a[0];break;
    case 'velocity':s.dq=a[0];break;
    case 'torque':s.raw=a[0];break;
    case 'bounded':s.command=a[0];break;
    case 'force':s.force=a[0];break;
    case 'advance':s.body=event.body;[s.time,s.xyz,s.velocity]=a;break;
    case 'hold':s.bounds=a[1];s.samples=a[0];break;
    case 'judge':s.result=a[0];break;
    default:throw Error('Unknown Go2 source stop');
  }
  return s;
}
