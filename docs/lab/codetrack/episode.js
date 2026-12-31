// Independent fixed-step evaluator. Commands are enqueued at 200 Hz and
// act on *subsequent* millisecond ticks, even in the zero-delay condition.
import {invoke,nested} from '../calls.js';
import {Tracker} from './controller.js';
import {attitude} from './motion.js';
import {sensors} from './conditions.js';
import {matrix,limit} from './math.js';

const degrees=180/Math.PI;
const event=(tag,...values)=>[tag,...values];

function initialState(mj,m,gains,first){
  const d=new mj.MjData(m),rot=new mj.DoubleBuffer(4);
  try{
    d.qpos.set(attitude(mj,rot,0,-Math.asin(first[124]),Math.atan2(first[125],first[126])),3);
    d.qpos.set(first.subarray(36,65),7);
    d.qpos[2]=1;
    mj.mj_kinematics(m,d);
    const z=[];
    for(let i=0;i<m.ngeom;i++){
      if(!m.geom_contype[i])continue;
      const body=mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,m.geom_bodyid[i]);
      if(body.endsWith('ankle_roll_link'))z.push(d.geom_xpos[3*i+2]-m.geom_size[3*i]);
    }
    if(z.length!==8)throw Error('Expected eight sole contacts');
    d.qpos[2]-=Math.min(...z);
    const start=new Float64Array(116);
    start.set(d.qpos.subarray(7));
    start.set(gains.kp.map(x=>x*gains.k[17]),29);
    start.set(gains.kd.map(x=>x*gains.k[18]),58);
    start.set(first.subarray(94,123),87);
    return {pose:d.qpos.slice(),start};
  }finally{rot.delete();d.delete()}
}

function actuate(d,u,offset,effort,force){
  const q=d.qpos,v=d.qvel,out=d.qfrc_applied;
  for(let j=0;j<29;j++){
    const angleError=u[j]-q[7+j]-offset[j];
    const pd=u[29+j]*angleError-u[58+j]*v[6+j];
    out[6+j]=limit(u[87+j]+pd,effort[j]);
  }
  d.xfrc_applied[7]=force;
  return [out[10],out[16]];
}
function squaredError(q,ref){
  let sum=0;
  for(let j=7;j<36;j++)sum+=(q[j]-ref[j])**2;
  return sum/29;
}

export class Episode {
  constructor(mj,model,rows,gains,spec){
    this.mj=mj;this.model=model;this.rows=rows;this.gains=gains;this.spec=spec;
    this.initial=initialState(mj,model,gains,rows[0]);
    this.data=new mj.MjData(model);
    this.reset();
  }
  reset(){
    const {mj,model,data,initial,spec}=this;
    mj.mj_resetData(model,data);
    data.qpos.set(initial.pose);
    mj.mj_forward(model,data);
    this.tracker=new Tracker(this.gains,initial.start);
    this.sense=sensors(spec);
    this.u=initial.start;this.pending=[];this.from=-1;
    this.steps=0;this.updates=0;this.total=0;this.maxTilt=0;
    this.last='';this.force=0;this.result=null;this.measured=null;
  }
  close(){this.data.delete()}
  get rmse(){return this.updates?degrees*Math.sqrt(this.total/this.updates):null}
  get elapsed(){return this.steps/1000}
  report(){
    return {condition:this.spec.condition,seed:this.spec.trial,steps:this.steps,updates:this.updates,
      result:this.result,seconds:this.elapsed,joint_error_deg:this.rmse,max_tilt_deg:this.maxTilt*degrees};
  }
  enqueue(i,command){
    const due=i*5+this.spec.delay+1;
    this.pending.push({due,i,u:command.slice()});
    return due;
  }
  apply(){
    const {steps,spec}=this;
    while(this.pending.length&&this.pending[0].due<=steps){
      const item=this.pending.shift();
      this.u=item.u;this.from=item.i;
    }
    const t=steps%3000;
    this.force=t>=400&&t<500?spec.force:0;
    return invoke('actuate',()=>actuate(this.data,this.u,spec.offset,this.gains.effort,this.force));
  }
  *finish(reason){
    this.result=reason;
    const r=invoke('report',()=>this.report());
    yield ['end',r.result,r.joint_error_deg,r.max_tilt_deg];
    return true;
  }
  *advance(){
    const {data:d,mj,model,rows,tracker,updates:i}=this;
    const q=d.qpos;
    const body=invoke('matrix',()=>matrix(q.subarray(3,7)));
    const tilt=Math.acos(limit(body[8],1));
    this.maxTilt=Math.max(this.maxTilt,tilt);
    yield ['pelvis',i,q[2],tilt];
    if(q[2]<.35)return yield* nested('finish',this.finish('fall'));
    const obs=invoke('sense',()=>this.sense(i,body,q,d.qvel));
    this.measured=obs;
    yield ['sense',obs[4],obs[33],obs[63]];
    const stop=yield* nested('Tracker.update',tracker.update(obs,rows,i,event));
    if(stop)return yield* nested('finish',this.finish(stop));
    const due=invoke('enqueue',()=>this.enqueue(i,tracker.command));
    yield ['queue',i,due,this.pending.length];
    this.total+=invoke('squaredError',()=>squaredError(q,rows[i]));
    this.updates++;
    yield ['score',this.rmse,this.maxTilt*degrees];
    if(this.updates===rows.length)return yield* nested('finish',this.finish('complete'));
    for(let h=0;h<5;h++){
      const [left,right]=invoke('apply',()=>this.apply());
      yield ['apply',this.from,left,right,this.force];
      invoke('mj_step',()=>mj.mj_step(model,d));
      this.steps++;
      yield ['step',this.steps,d.qpos[2],d.qpos[11]];
    }
    return false;
  }
  *tick(keys,format){
    // Preserve all five torque updates and states. Advancing a whole tick
    // spends exactly 5 ms of display time, without predicting the next command.
    const it=nested('advance',this.advance());
    let first=true;
    try{
      for(;;){
        const {value,done}=it.next();
        if(done)return value;
        const [tag,...args]=value;
        this.last=tag;
        const hold=tag==='step'?(first?.00035:.0007):tag==='apply'?(first?.0001:.0003):.00005;
        if(tag==='step')first=false;
        yield {line:keys.get(tag),value:format(tag,args),hold};
      }
    }finally{it.return?.()}
  }
}
