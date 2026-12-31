// The loops below follow g1_standalone.main, g1_fall_recovery_walk.main
// and eval_lv3.eval_omni_and_push from the pinned release (MIT).
import {invoke,nested} from '../calls.js';
import {attitude,gait,pronePose,Recovery} from './policy.js';
import {emptyState,graceful,impulse,omniSchedule,sample,speeds} from './graceful.js';

const steps={supine:5750,prone:4750,walk:5000,omni:7600,push:4000};
const tests={supine:5500,prone:3000,walk:2000};
export const isGrace=opt=>opt.mode==='omni'||opt.mode==='push';
export function validate({mode='supine',trial=1,dv=1.2}={}){
  if(!Object.hasOwn(steps,mode))throw Error('Unknown G1 mode');
  if(!Number.isInteger(trial)||trial<1||trial>(mode==='omni'?32:64)||!speeds.includes(dv))
    throw Error('Invalid G1 trial');
  return {mode,trial,dv};
}

function drop(mj,m,d){
  // compute_supine_q0: damp a physical drop, copy only qpos, then
  // recenter x and y in a fresh zero-velocity world. No saved pose.
  const pre=new mj.MjData(m);
  try{
    mj.mj_resetData(m,pre);
    pre.qpos[2]=.22;
    pre.qpos.set([Math.cos(-Math.PI/4),0,Math.sin(-Math.PI/4),0],3);
    mj.mj_forward(m,pre);
    for(let k=0;k<350;k++){
      const u=pre.ctrl,v=pre.qvel;
      for(let j=0;j<29;j++)u[j]=-2.5*v[j+6];
      mj.mj_step(m,pre);
    }
    d.qpos.set(pre.qpos);d.qpos[0]=0;d.qpos[1]=0;
  }finally{pre.delete()}
}
export function integrationTest(mode,d,stage){
  const [x,y,z]=d.qpos,dist=Math.hypot(x,y);
  if(mode==='walk')return x>5&&z>.55;
  return stage===5&&(mode==='prone'?z>.60&&dist>2.5:z>.65&&dist>4);
}

export class Episode {
  constructor(mj,model,opts){
    this.mj=mj;this.model=model;this.options=validate(opts);
    this.mode=this.options.mode;
    this.arena=isGrace(this.options);
    this.data=new mj.MjData(model);
    this.dt=model.opt.timestep;
    this.limit=steps[this.mode];
    this.reset();
  }
  reset(){
    const {mj,model,data:d,mode}=this;
    mj.mj_resetData(model,d);
    this.s=0;this.passed=null;this.firstFailure=0;this.alive=true;
    this.phase='start';this.push=null;this.command=null;this.support=null;
    this.xerr=0;this.yerr=0;this.nerr=0;this.check=null;this.updates=0;
    this.last='';this.recovery=null;this.state=null;this.measured=null;
    if(this.arena){
      sample(d,this.options);
      this.state=emptyState();
    }else if(mode!=='walk'){
      this.recovery=new Recovery();
      if(mode==='prone')d.qpos.set(pronePose);
      else drop(mj,model,d);
    }
    mj.mj_forward(model,d);
  }
  close(){this.data.delete()}
  get elapsed(){return this.s*this.dt}
  stage(t){
    if(this.arena)return !this.alive?'down':this.mode==='push'?'push':String(this.command[3]);
    if(!this.recovery)return 'walk';
    if(this.recovery.stage===0)return t<1.95?'roll':'settle';
    return ['roll','pushUp','kneel','rise','stand','walk'][this.recovery.stage];
  }
  // The post-step predicates in eval_lv3 run every two integration steps.
  checkArena(){
    const {qpos:p,qvel:v}=this.data;
    const {roll,pitch,yaw}=attitude(p);
    if(!(p[2]>.42&&Math.abs(roll)<.78&&Math.abs(pitch)<.78)&&this.alive){
      this.alive=false;this.firstFailure=this.s;this.phase='down';
    }
    if(this.mode==='omni'&&this.alive){
      const cy=Math.cos(yaw),sy=Math.sin(yaw);
      this.xerr+=(cy*v[0]+sy*v[1]-this.command[0])**2;
      this.yerr+=(-sy*v[0]+cy*v[1]-this.command[1])**2;
      this.nerr++;
    }
    if(this.s===this.limit)this.passed=this.alive;
    return [p[2],roll,pitch];
  }
  *policy(t){
    const d=this.data;
    if(this.arena){
      if(this.mode==='push'&&this.alive&&(this.s===1250||this.s===2500)){
        const delta=invoke('impulse',()=>impulse(d.qvel,this.s,this.options));
        this.push={t,delta};
        yield ['impulse',...delta];
      }
      this.command=this.mode==='push'?[1.15,0,0]:invoke('omniSchedule',()=>omniSchedule(t));
      yield ['command',...this.command];
      const tau=yield* nested('graceful',graceful(d.qpos,d.qvel,t,2*this.dt,this.state,this.command));
      return this.alive?tau:new Float64Array(29);
    }
    if(this.recovery)return yield* nested('Recovery.step',this.recovery.step(d,t));
    return yield* nested('gait',gait(d.qpos,d.qvel,t,true));
  }
  *advance(){
    const {mj,model,data:d,mode}=this;
    const t=this.elapsed;
    this.updates++;
    // A controller call always begins a tick. While rolling this happens at
    // every step, then the same command drives the intervening odd step.
    const u=yield* nested('policy',this.policy(t));
    invoke('ctrl.set',()=>d.ctrl.set(u));
    yield ['apply',u[3],u[9]];
    invoke('mj_step',()=>mj.mj_step(model,d));this.s++;
    yield ['step',this.elapsed,d.qpos[2]];
    if((this.s&1)&&this.recovery?.stage!==0){
      invoke('mj_step',()=>mj.mj_step(model,d));this.s++;
      yield ['hold',this.elapsed,d.qpos[2]];
    }
    if(this.arena){
      this.measured=invoke('checkArena',()=>this.checkArena());
      yield ['bounds',...this.measured,this.alive];
    }else if(this.s===tests[mode]){
      this.passed=invoke('integrationTest',()=>integrationTest(mode,d,this.recovery?.stage));
      this.check={s:this.s,stage:this.recovery?.stage,x:d.qpos[0],y:d.qpos[1],z:d.qpos[2],passed:this.passed};
      yield ['test',this.passed,this.elapsed,d.qpos[2]];
    }
    if(this.s===this.limit){
      const report=invoke('report',()=>this.report());
      yield ['end',report.distance,report.speed,report.passed];
      return true;
    }
    return false;
  }
  report(){
    const {qpos:p,qvel:v}=this.data;
    return {mode:this.mode,steps:this.s,updates:this.updates,passed:this.passed,check:this.check,
      failure:this.firstFailure,end:Array.from(p.subarray(0,3)),velocity:Array.from(v.subarray(0,3)),
      distance:Math.hypot(p[0],p[1]),speed:Math.hypot(v[0],v[1]),
      rmse:[Math.sqrt(this.xerr/Math.max(1,this.nerr)),Math.sqrt(this.yerr/Math.max(1,this.nerr))]};
  }
  *tick(keys,format){
    const it=nested('advance',this.advance());
    const t=this.elapsed;
    let spent=0;
    try{
      for(;;){
        const {done,value}=it.next();
        if(done)return value;
        const [key,...args]=value;
        this.last=key;
        if(key==='phase')this.support=args;
        if(key==='command'||key==='rollTarget'||key==='damp'||key==='pushUp'||key==='kneel'||
           key==='stand'||key==='heading'||key==='attitude'||key==='apply'){
          this.phase=this.stage(t);
        }
        // Reserve exactly 2 ms per mj_step, including ticks with two steps.
        // Partial holds let a fast frame freeze on the operation in progress.
        let hold=0;
        if(key==='step')hold=Math.max(0,this.dt-spent);
        else if(key==='hold')hold=this.dt;
        else if(!['bounds','test','end'].includes(key)){
          hold=Math.min(.00019,Math.max(0,.00175-spent));
          spent+=hold;
        }
        yield {line:keys.get(key),value:format(key,args),hold};
      }
    }finally{it.return?.()}
  }
}
