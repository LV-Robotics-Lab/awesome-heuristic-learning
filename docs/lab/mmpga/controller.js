
// Adapted from york1to/mmpga, MIT. The route and IK endpoints are preplanned;
// each physical step, steering command and contact decision is computed here.
import {Robot,clamp,dt,maxabs} from './body.js';

const turned=a=>Math.atan2(Math.sin(a),Math.cos(a));
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export class Execution extends Robot {
  constructor(world,branch=1){
    super(world);
    this.branch=branch;
    this.program=this.plan.cases[branch];
    this.cursor=-1;
    this.action={op:'start',path:'start'};
    this.stage='start'; this.distance=0;this.maxHeight=-Infinity;
    this.met=null;this.landing=null;this.result=null;this.still=0;this.far=0;
    this.jawForce=0;this.aborted='';this.stopDescent=false;
    this.runtimeCalls=0;
  }
  *tick(v=0,w=0,u=0){
    const q=this.d.qpos,i=this.free,x=q[i],y=q[i+1];
    for(const op of this.step(v,w,u)){
      if(op==='physics'){
        this.distance+=Math.hypot(q[i]-x,q[i+1]-y);
        this.maxHeight=Math.max(this.maxHeight,this.d.xpos[3*this.hp+2]);
      }
      yield op;
    }
  }
  *follow(a){
    const P=a.P,last=P.length-1,[x,y,end]=P[last];
    if(a.lift!==undefined){this.goal[8]=a.lift;this.rate[8]=.25}
    const room=new Map();
    for(const [clear,keys] of a.room)for(const key of keys)room.set(key,clear);
    const lengths=[0];
    for(let i=last-1;i>=0;i--){
      const p=P[i],q=P[i+1];
      lengths.unshift(lengths[0]+Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1])+.25*Math.abs(q[2]-p[2]));
    }
    let k=0,was=this.at()[2],best=1e9,t=this.d.time,moved=t;
    while(true){
      const [px,py,yaw]=this.at(); was+=turned(yaw-was);
      const stop=Math.min(k+25,P.length);
      let min=Infinity;
      for(let j=k;j<stop;j++){
        const p=P[j],cost=Math.hypot(p[0]-px,p[1]-py)+.25*Math.abs(p[2]-was);
        if(cost<min){min=cost;k=j}
      }
      const far=Math.hypot(x-px,y-py),askew=Math.abs(end-was),left=k===last?far:lengths[k];
      this.pathIndex=k;this.far=far;
      if(far<.012&&askew<.012)break;
      this.aim=P[Math.min(k+(far>.3?5:3),last)];
      const key=Math.trunc((py-this.plan.y0)/.03)*10000+Math.trunc((px-this.plan.x0)/.03);
      if(!room.has(key)){this.aborted='corridor';return}
      this.clearance=Math.max(0,room.get(key)-.2);
      const fast=Math.max(a.least,Math.min(.55,.15+1.2*this.clearance));
      const gain=far>.12||k<last?3:2.5, vx=gain*(this.aim[0]-px),vy=gain*(this.aim[1]-py);
      const cap=left>.02?Math.min(fast,.06+1.6*left):.08;
      const gain2=Math.min(1,cap/Math.max(Math.hypot(vx,vy),1e-6));
      const c=Math.cos(was),s=Math.sin(was),rx=vx*gain2,ry=vy*gain2;
      const w=clamp(3*(this.aim[2]-was),-1.4,1.4);
      yield 'follow';
      yield* this.tick(c*rx+s*ry,w,c*ry-s*rx);
      if(left+.25*askew<best-.02){best=left+.25*askew;moved=this.d.time}
      if(this.jam||(this.norm()>.09&&(!this.sill()||this.norm()>.16))){this.aborted='jam';return}
      if(this.d.time-moved>3||this.d.time-t>a.most){
        if(far>=.025||askew>=.03)this.aborted='stalled';
        break;
      }
    }
  }
  *stop(){
    while(maxabs(this.v)>.002)yield* this.tick();
  }
  *creep([x,y,a],fast=.25,most=20){
    this.aim=[x,y,a];
    let moved=this.d.time,t=moved,best=9;
    while(true){
      const [px,py,b]=this.at(),dx=x-px,dy=y-py;
      this.far=Math.hypot(dx,dy);
      if(this.far<.008)break;
      if(this.far<best-.01){best=this.far;moved=this.d.time}
      if(this.d.time-moved>1.5||this.d.time-t>most){
        if(this.far>=.02)this.aborted='stalled';
        break;
      }
      const v=Math.min(fast,.03+1.5*this.far)/this.far,c=Math.cos(b),s=Math.sin(b);
      yield 'creep';
      yield* this.tick(v*(c*dx+s*dy),clamp(3*turned(a-b),-.8,.8),v*(c*dy-s*dx));
    }
  }
  *face(a){
    let t=this.d.time,last=t,best=9;
    while(this.d.time-t<8&&this.d.time-last<1){
      const e=turned(a-this.at()[2]);
      if(Math.abs(e)<=.01)break;
      if(Math.abs(e)<best-.02||Math.abs(e)<.06){
        if(Math.abs(e)>.06||best>.06)last=this.d.time;
        best=Math.min(best,Math.abs(e));
      }
      yield 'face';
      yield* this.tick(0,clamp(3*e,-1.6,1.6)+.05*Math.sign(e));
    }
    yield* this.stop();
  }
  *back(distance){
    const from=this.at(),t=this.d.time,contacts=this.baseHits();
    while((this.far=Math.abs(distance)-near(this.at(),from))>0&&this.d.time-t<3){
      if([...this.baseHits()].some(b=>!contacts.has(b)))break;
      yield 'back';
      yield* this.tick(-Math.sign(distance)*.2);
    }
  }
  *settle(most){
    const {d}=this,t=d.time;
    this.still=0;this.limit=Math.max(.06,this.norm()+.04);
    while(d.time-t<most&&this.still<60&&this.norm()<this.limit){
      yield* this.tick();
      const ctrl=d.ctrl,v=d.qvel;
      this.still=this.motors.every(i=>Math.abs(this.goal[i]-ctrl[i])<.001)
        &&this.left.there(d)&&this.right.there(d)&&this.bodyDofs.every(i=>Math.abs(v[i])<.05)?this.still+1:0;
      yield 'settle';
    }
    if(this.norm()>=this.limit){
      for(const i of this.motors)this.goal[i]=d.ctrl[i]=d.qpos[this.q[i]];
      // No speculative replan. Report failure if this preplanned route would backtrack.
      this.aborted='lean';
    }
  }
  *send({q,slow}){
    const ctrl=this.d.ctrl;
    let seconds=.02;
    for(let i=0;i<7;i++)seconds=Math.max(seconds,Math.abs(q[i]-ctrl[i+8])/(i?1.4:.25));
    this.sendTime=seconds/=slow;
    for(let i=0;i<7;i++){
      this.goal[i+8]=q[i];
      this.rate[i+8]=Math.max(Math.abs(q[i]-ctrl[i+8])/seconds,.001);
    }
    yield 'send';
    yield* this.settle(seconds+2);
  }
  *run(seconds){
    for(let k=0;k<Math.trunc(seconds/dt);k++)yield* this.tick();
  }
  *grip(a){
    const h=this.left;h.press=0;h.goal=clamp(a.width,0,.16);
    if(a.aim){
      const p=this.d.subtree_com.subarray(this.hp*3,this.hp*3+3);
      const offset=Math.hypot(...a.aim.map((x,i)=>p[i]-x));
      this.jawForce=clamp(9.8*this.kg*(1.2+offset/.04),12,120);
    }
    yield 'grip';
    yield* this.settle(2.5);
  }
  *pauseFor(a){
    if(a.check==='press'){
      this.left.press=this.jawForce;
      yield 'press';
    }else if(a.check==='grasp'){
      if(!this.has()){this.aborted='empty';return}
      this.grasp();yield 'grasp';
    }else if(a.check==='support'){
      if(!this.has()){this.aborted='lost';return}
      this.met=this.stands();yield 'support';
    }else if(a.check==='placement'){
      this.landing=this.placement(); yield 'placement';
    }
    if(a.path.includes('/face/'))yield* this.face(this.creepTarget[2]);
    yield* this.run(a.seconds);
  }
  stageFor(a){
    const p=a.path;
    if(a.check==='placement')return 'score';
    if(a.check==='support')return 'test';
    if(a.op==='let')return 'let';
    if(p.startsWith('go_to/'))return 'start';
    if(p.includes('/follow'))return this.holding?'drive':'approach';
    if(p.includes('/grip/')||a.check==='grasp')return a.width?'open':'close';
    if(p.includes('/away/')||p.includes('/leave/'))return 'lift';
    if(p.includes('/carry/'))return 'fold';
    if(!p.includes('/place/'))return 'reach';
    if(a.until)return 'land';
    if(this.holding)return 'place';
    return 'retreat';
  }
  *execute(a){
    this.aim=null;this.still=0;this.far=0;this.clearance=0;
    if(a.op==='follow'){
      if(a.lift===undefined&&!this.has()){this.aborted='lost';return}
      yield* this.follow(a);
    }else if(a.op==='stop')yield* this.stop();
    else if(a.op==='run')yield* this.pauseFor(a);
    else if(a.op==='settle'){
      if(a.creep){
        if(!this.has()){this.aborted='lost';return}
        this.goal[8]=a.lift;this.rate[8]=a.speed;this.creepTarget=a.creep;
        yield 'lift';
      }
      yield* this.settle(a.most);
      if(a.creep&&this.program[this.cursor+1].op!=='creep'){
        yield* this.creep(a.creep);yield* this.stop();
      }
    }else if(a.op==='grip')yield* this.grip(a);
    else if(a.op==='send'){
      if(a.path.includes('/tuck/')&&!this.holding)this.left.goal=.02;
      if(a.path.includes('/carry/')&&!this.carried){
        if(!this.has()){this.aborted='lost';return}
        this.carry();this.carried=true;
      }
      if(a.until&&this.stopDescent)return;
      if(a.until&&!this.descending){
        if(!this.has()){this.aborted='lost';return}
        this.descending=true;
      }
      yield* this.send(a);
      if(a.until&&!a.path.includes('/trim/')){
        this.stopDescent=this.stands();
        yield 'probe';
      }
    }else if(a.op==='creep')yield* this.creep(a.target,a.fast,a.most);
    else if(a.op==='back')yield* this.back(a.far);
    else if(a.op==='let'){
      this.release();yield 'let';yield* this.settle(2.5);
    }else throw Error('Unknown action');
  }
  *play(){
    yield* this.start();
    yield 'ready';
    for(let i=0;i<this.program.length;i++){
      const a=this.program[i];
      this.cursor=i;this.action=a;this.stage=this.stageFor(a);
      if(!(a.until&&this.stopDescent))yield 'begin';
      yield* this.execute(a);
      if(this.aborted)break;
    }
    const disturbed=this.disturbedObjects().length,lean=this.norm();
    const reason=this.aborted||(this.landing?.fell?'fell':!this.met?'unsupported':lean>.08?'balance':disturbed?'upset':'');
    this.result={ok:!reason,reason,disturbed,lean,support:this.met,score:this.landing,
      steps:this.time()-250,distance:this.distance,maxHeight:this.maxHeight};
    yield 'score';
    return this.result;
  }
}
