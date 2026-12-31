// A retained event contains values available at that exact Python suspension.
// Geometry changes only when qpos has changed. Packets, actuator commands and
// measurements are independent, so an old packet cannot replace the true pose.
const yaw=q=>Math.atan2(2*(q[3]*q[6]+q[4]*q[5]),1-2*(q[5]**2+q[6]**2));
const noForce=[0,0,0,0,0,0];
const frame=(p,a)=>({x:p[0],y:p[1],a});
const relative=(p,base)=>{
  const x=p[0]-base.x,y=p[1]-base.y,c=Math.cos(base.a),s=Math.sin(base.a);
  return [c*x+s*y,c*y-s*x];
};
export const faultTests=['sensor_dead','topple'];
export function project(previous,event,test){
  const {op,items:a}=event;
  if(op==='start'){
    const [q,p]=a;
    return {op,q,p,body:event.body,model:event.model,time:0,base:frame(q,yaw(q)),phase:'settle',
      pad:noForce,forward:null,side:null,motion:0,trial:0,feet:[0,0,0,0],stale:false};
  }
  const s={...previous,op};
  switch(op){
    case 'settle':
      [s.time,s.q,s.ctrl]=a;s.body=event.body;break;
    case 'setup':s.setup=a;s.phase='起';s.soft=true;break;
    case 'clocks':s.clocks=a;s.phase='起';s.soft=false;break;
    case 'sample':case 'lost':case 'packet':
      s.sampleAt=a[0];s.stale=op==='lost';s.age=s.stale?a[1]:0;
      if(!s.stale)s.freshAt=a[0];
      break;
    case 'read':
      s.read=a;s.age=a[4];s.command=a[5];s.phase=a[6];s.rp=a[7];
      s.gait=null;s.aim=null;s.plan=null;s.ik=null;s.assist=null;s.lastRead=event.cycle;
      break;
    case 'limp':
      s.next=a[0];s.phase=a[1];s.limp=true;s.limpAt??=s.time-1;break;
    case 'tilt':s.rp=a[0];s.gyro=a[1];break;
    case 'bias':s.bias=a;break;
    case 'rise':s.rise=a[0];break;
    case 'standing':case 'walk':case 'braked':s.phase=a[0];break;
    case 'weigh':s.scale=a;break;
    case 'gait':s.phase=a[0];s.gait=a;break;
    case 'aim':s.aim=a;break;
    case 'feet':s.plan=a;break;
    case 'inverse':s.ik=a;break;
    case 'stand':s.standing=a;break;
    case 'velocity':case 'predict':s.estimate=a[0];break;
    case 'assist':s.assist=a;break;
    case 'target':s.next=a[0];s.phase=a[1];break;
    case 'queue':s.queue=a;break;
    case 'write':s.written=a[0];break;
    case 'begin':
      s.begin=a[1];s.i0=a[0];
      if(s.measure?.[0]===s.i0)s.origin=frame(s.measure[1],s.measure[1][2]);
      break;
    case 'accept':s.release=a[0];s.target=a[1];s.soft=a[2];break;
    case 'pd':s.pd=a[0];s.ratio=a[1];s.speed=a[2];s.soft=a[3];break;
    case 'motor':s.ctrl=a[0];s.limit=a[1];break;
    case 'sdk':
      s.release=a[0];s.ctrl=a[1];s.soft=a[2];s.target=s.next;s.pd=s.ctrl;break;
    case 'clear':s.pad=noForce;break;
    case 'shove':case 'twist':s.pad=a[1];break;
    case 'physics':
      s.body=event.body;[s.time,s.q,s.velocity,s.pad]=a;
      s.motion++;s.trial=s.time-1;
      break;
    case 'contact':case 'record':{
      const [i,x,tilt,body,feet,i0]=a;
      s.measure=a;s.tilt=tilt;s.grounded=body;s.feet=feet;
      if(op==='record'){s.ratio=a[6];s.speed=a[7]}
      s.peak=Math.max(s.peak||0,s.ratio);
      s.maxSpeed=Math.max(s.maxSpeed||0,s.speed);
      if(i===i0)s.origin=frame(x,x[2]);
      break;
    }
    case 'limits':s.limits=a;break;
    case 'travel':s.travel=a;break;
    case 'still':s.still=a;break;
    case 'motion':s.report=a;break;
    case 'protect':s.protect=a;break;
    case 'safe':s.safe=a;break;
    case 'result':s.result=a[0];s.steps=event.steps;break;
    default:throw Error('Unknown stop '+op);
  }
  if(s.origin&&(op==='begin'||op==='contact'||op==='record')){
    const [f,l]=relative(s.measure[1],s.origin);
    s.forward=f;s.side=l;
    s.walkTime=(s.measure[0]-s.i0)*s.model.dt;
    if(!faultTests.includes(test)){
      if(s.measure[0]===s.i0+Math.round(10/s.model.dt))s.ten=f;
      if(s.measure[0]===s.i0+Math.round(11.5/s.model.dt))s.stop=s.measure[1];
      if(s.stop)s.drift=Math.max(s.drift||0,Math.hypot(s.measure[1][0]-s.stop[0],s.measure[1][1]-s.stop[1]));
    }
  }
  return s;
}

export function landmarks(test,t){
  const opts=[
    ['read',t('First sample','首帧输入'),e=>e.op==='read'],
    ['rise',t('Rise','起身'),e=>e.op==='rise'],
    ['weigh',t('Weigh','估重心'),e=>e.op==='weigh'],
    ['walk',t('Walk','起步'),e=>e.op==='walk'],
    ['plan',t('Foot plan','落脚计划'),e=>e.op==='feet'&&e.state.gait[2]===1],
  ];
  if(test==='push'||test==='topple')opts.push(['force',test==='push'?t('Shove','横推'):t('Twist','推翻'),e=>e.op==='shove'||e.op==='twist']);
  if(test.startsWith('sensor_'))opts.push(['gap',t('Lost packet','断帧'),e=>e.op==='lost'&&e.state.origin]);
  if(faultTests.includes(test))opts.push(['limp',t('Damping','保护'),e=>e.op==='limp']);
  else opts.push(['brake',t('Brake','刹车'),e=>e.op==='read'&&e.items[5]===0],
    ['hold',t('Stand still','停稳'),e=>e.state.stop]);
  opts.push(['judge',t('Judge','判分'),e=>e.op==='limits'||e.op==='protect'||e.op==='safe'||e.last]);
  return opts;
}
