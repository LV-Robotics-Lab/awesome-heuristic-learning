import {init} from './runtime.js';

const programs=['C321','A436'];
let sim,lanes,focus,queue=[],seq,cycle;
function tick(i,priority){
  const before=lanes;
  const r=sim.step(i),s=r.status,prior=before[i].status;
  const player=programs[i];
  const n=r.calls['_physics_step:316'].mj_step;
  if(n!==r.calls['_physics_step:320'].post_substep||n!==r.calls['step:350']._physics_step)
    throw Error('Sprint judge and physics lost synchronization');
  if(!s.integrity)throw Error('Sprint integrity check failed');
  const current={status:s,pose:r.pose,ctrl:r.ctrl,blend:r.data.blend};
  const after=before.slice();after[i]=current;lanes=after;
  const end=lanes.every(a=>a.status.done);
  const call=(scope,lines)=>lines.flatMap(line=>
    Object.entries(r.calls[scope+':'+line]||{}).map(([fn,n])=>({path:player+' › '+scope+' › '+fn,n})));
  const payload={count:r.count,fired:r.fired,pos:r.pos,speed:r.speed,vx:r.vx,pitch:r.pitch,
    ctrl:r.ctrl,data:r.data,n};
  cycle++;
  function mark(key,scope,lines,step=false){
    const calls=call(scope,lines);
    const pos=key===1?1:key<=15?key+i*14:key+14;
    const item={cycle,pos,key,i,owner:player+' › '+scope,calls:calls.length?calls:undefined,
      lanes:step?after:before,tick:payload};
    queue.push(item);
    return item;
  }
  mark(1,'advance',[94]);
  mark(2,'act',[27]);
  mark(3,'act',[28]);
  mark(4,'act',[29]);
  mark(5,'act',[31]);
  if(r.fired){
    mark(6,'act',[33,34,35,37]);
    mark(7,'act',[40]);
    mark(8,'act',[41]);
    mark(9,'act',[47,48]);
    mark(10,'act',[49,50]);
    mark(11,'act',[52]);
    mark(12,'act',[53,56,57]);
    mark(13,'act',[58]);
    mark(14,'act',[59]);
  }
  mark(15,'act',[60]);
  mark(16,'step',[332,345]);
  mark(17,'_physics_step',[316],true);
  if(r.calls['post_substep:315'])mark(18,'post_substep',[304,315,320],true);
  if(r.calls['post_substep:329'])mark(19,'post_substep',[324,329,331],true);
  if(s.mark!==null&&prior.mark===null)mark(20,'post_substep',[344,345],true);
  mark(21,'_physics_step',[320,321],true);
  mark(22,'step',[372],true);
  if(s.done)mark(23,'finalize',[384],true);
  const last=queue.at(-1);
  last.last=end;last.cycleEnd=true;
  if(s.done){last.delay=390;last.yieldFrame=true}
  else if(prior.mark===null&&s.mark!==null){
    const crossed=queue.findLast(q=>q.key===20);
    crossed.yieldFrame=true;crossed.delay=210;
  }else if(priority){
    // Stay on the current phase of a stride. Settling uses the start flag,
    // launch highlights state feedback, and the blend follows the gait ramp.
    // In cruise, successive groups of strides follow the signal into MuJoCo.
    let key;
    if(!r.fired||r.count===1)key=5;
    else if(r.data.blend===0)key=r.count<20?6:8;
    else if(r.data.blend<1)key=2;
    else if(prior.mark!==null)key=21;
    else key=[9,10,11,12,13,15,17,18,19,22][Math.floor((r.count-1)/24)%10];
    const stop=queue.findLast(q=>q.cycle===cycle&&q.key===key)||last;
    stop.yieldFrame=true;
    if(r.count===1)stop.delay=220;
  }
}
function advance(){
  const order=[1-focus,focus].filter(i=>!lanes[i].status.done);
  if(!order.length)throw Error('Race already complete');
  order.forEach((i,k)=>tick(i,k===order.length-1));
}
async function handle(r){
  if(r.type==='boot'){
    sim=await init();
    const {scene,sources}=sim;
    const buffers=new Set(scene.parts.filter(p=>p.vertices).map(p=>p.vertices.buffer));
    postMessage({type:'ready',info:{scene,files:sources}},[...buffers]);
    return;
  }
  if(r.type==='start'){
    lanes=sim.start(r.payload.seed);
    focus=r.payload.focus;seq=r.seq;cycle=0;queue=[];
  }
  if(r.seq!==seq)return;
  const batch=[];
  do{
    if(!queue.length)advance();
    const e=queue.shift();batch.push(e);
    if(e.last||(r.untilCycle&&e.yieldFrame))break;
  }while(batch.length<r.count);
  postMessage({type:'batch',seq,batch});
}
let chain=Promise.resolve();
self.onmessage=({data:r})=>chain=chain.then(()=>handle(r)).catch(e=>
  postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-420)}));
