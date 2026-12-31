// Evaluator side. The image program receives no reference poses, contact
// labels, push schedule, or access to the joint-state arrays below.
import {invoke,nested} from '../calls.js';
import {play} from './program.js?v=workcell1';
const {PI,abs,cos,sin,asin,acos,atan2,hypot,sqrt}=Math;
const rad=180/PI;
const a=hypot(.28358,.028726),b=hypot(.24221,.068514),shoulder=atan2(.028726,.28358);
const elbow=atan2(.068514,.24221),pitch=atan2(.087136,.996196);
const lo=[-2.618,0,-2.697,-1.832,-1.22,-3.14],hi=[2.618,3.14,0,1.832,1.22,3.14];
const moving=[0,1,2,3,4,5,8,9,10,11,12,13];
const mm=v=>(1000*v).toFixed(2)+' mm';
const angle=v=>(v*rad).toFixed(2)+'°';
const stop=Symbol('stopped');

function inverse(i,[x,y,z,yaw,gap],fork){
  if(fork){x+=.104*sin(yaw);y-=.104*cos(yaw)}
  x-=(2*i-1)*.114;y+=.337;
  const d=hypot(x,y),off=.0014165;
  if(d<=off)throw Error('reach');
  const theta=atan2(y,x)-asin(off/d);
  const horizontal=sqrt(d*d-off*off),vertical=z+.124+.091-(.204+.123);
  const radius=hypot(horizontal,vertical);
  if(radius<=a-b||radius>=a+b)throw Error('reach');
  const u=PI-shoulder-atan2(vertical,horizontal)-acos((radius*radius+a*a-b*b)/(2*radius*a));
  const v=acos((radius*radius-a*a-b*b)/(2*a*b))-(PI-elbow);
  const q=[theta-PI/2,u,v,0,PI/2+pitch-u-v,theta-PI/2-yaw,gap,gap];
  for(let j=0;j<6;j++)if(q[j]<lo[j]||q[j]>hi[j])throw Error('joint'+(j+1));
  if(gap<.002||gap>.035)throw Error('gap');
  return q;
}

export class Trial {
  constructor(world){
    Object.assign(this,world);
    const {model:m,body,items,trial:t}=world;
    this.cube=t.task==='cube';this.buds=t.task==='buds';
    this.face=body('face');this.lid=body('lid');
    this.leftRight=[body('w0'),body('w1')];
    this.fingers=[0,1].map(i=>[body('f'+i+'0'),body('f'+i+'1')]);
    this.robot=new Set([...this.fingers.flat(),...this.leftRight]);
    for(let j=1;j<=6;j++)for(const i of [0,1])this.robot.add(body('arm'+i+'_'+j));
    this.forbidden=new Set([...this.robot,body('base0'),body('base1'),0]);
    if(this.forbidden.has(-1))throw Error('Incomplete robot');
    this.jointLimits=m.jnt_range.slice();
    this.lead=Array.from({length:16},(_,i)=>i%8>=6?0:-m.actuator_biasprm[10*i+2]/m.actuator_gainprm[10*i]);
    const [x,y,phi]=t.goal,pitch=items.length===4?.079:.032;
    this.target=items.map((_,i)=>{
      const s=pitch*(i-(items.length-1)*.5);
      return [x+s*cos(phi),y+s*sin(phi),t.poses[i][2]];
    });
    this.clear();
  }
  clear(){
    this.last=this.data.ctrl.slice();
    this.delta=new Float64Array(16);
    this.targetPair=this.trial.info.rest;
    this.clock=this.n=this.settle=this.turn=this.limit=this.peak=this.active=this.remaining=0;
    this.retries=0;this.ready=true;this.seeing=true;this.hits=[];this.excursions=[];
    this.arms=new Set();this.lifts=new Set();this.touched=false;
    this.misses=new Set();this.shots=[];this.worst=[0,0,0,0];
    this.event=null;this.result=null;this.frame=null;this.votes=null;
  }
  restart(){this.reset();this.clear()}
  isForbidden(a,b){return this.robot.has(a)&&this.forbidden.has(b)}
  inspect(pairs){
    const contacts=new Set();
    const add=(a,b)=>{
      if(!this.robot.has(a))return;
      contacts.add(a*256+b);
      if(this.isForbidden(a,b)){
        this.misses.add('arm collision');
        const names=this.trial.info.bodies;
        this.misses.add(names[a]+':'+names[b]);
      }
    };
    for(const [a,b] of pairs){add(a,b);add(b,a)}
    const held=(i,b)=>this.fingers[i].every(f=>contacts.has(f*256+b));
    const xyz=this.data.xpos;
    this.items.forEach((piece,j)=>{
      if(xyz[3*piece+2]<=this.target[j][2]+.05)return;
      for(const arm of [0,1])if(held(arm,piece)){
        this.arms.add(arm);this.lifts.add(j);
      }
      if(this.cube&&held(0,piece)&&held(1,this.face))this.turn=Math.max(this.turn,this.data.qpos.at(-1));
    });
    if(this.buds&&!this.touched)this.touched=this.fingers.flat().some(f=>contacts.has(256*f+this.lid));
  }
  push(){
    if(!this.trial.pushes.length)return false;
    const p=this.data.xpos,o=this.items[0]*3;
    if(p[this.leftRight[this.active]*3+2]>.12&&!this.remaining)this.ready=true;
    if(!this.ready||this.hits.length>=2)return false;
    const [height,heading,accel]=this.trial.pushes[this.hits.length];
    const distances=this.leftRight.map(b=>hypot(p[3*b]-p[o],p[3*b+1]-p[o+1]));
    const i=distances[1]<distances[0]?1:0;
    if(p[3*this.leftRight[i]+2]>=height||distances[i]>=.028)return false;
    this.active=i;this.start=[p[o],p[o+1]];this.excursions.push(0);
    const f=this.model.body_mass[this.items[0]]*accel;
    const force=this.data.xfrc_applied;
    force[o*2]=f*sin(heading);force[o*2+1]=-f*cos(heading);
    this.ready=false;this.remaining=4;
    return true;
  }
  measure(){
    const d=this.data,idx=3*this.items[0],p=d.xpos;
    const q=d.qpos,v=d.qvel;
    for(const i of moving){
      this.limit=Math.max(this.limit,q[i]-this.jointLimits[2*i+1],this.jointLimits[2*i]-q[i]);
      this.peak=Math.max(this.peak,abs(v[i]));
    }
    if(this.limit>.001)this.misses.add('joint limit');
    if(this.excursions.length&&!this.ready){
      const j=this.excursions.length-1,r=hypot(this.start[0]-p[idx],this.start[1]-p[idx+1]);
      this.excursions[j]=Math.max(this.excursions[j],r);
      if(this.remaining&&!--this.remaining){
        d.xfrc_applied.fill(0,idx*2,idx*2+6);
        this.hits.push(r);
      }
    }
  }
  step(requested){
    const d=this.data,control=d.ctrl;
    for(let j=0;j<16;j++){
      this.delta[j]=(requested[j]-this.last[j])/5;
      control[j]=this.last[j]+this.lead[j]*this.delta[j]/.002;
    }
    for(let j=0;j<5;j++){
      for(let k=0;k<16;k++)control[k]+=this.delta[k];
      invoke('mj_step',()=>this.mj.mj_step(this.model,d));
      const pairs=d.ncon?this.contacts():[];
      if(j===4||pairs.some(([a,b,g,h])=>this.isForbidden(a,b)||this.isForbidden(b,a)||
        this.buds&&!this.touched&&(g===this.model.body_geomadr[this.lid]||h===this.model.body_geomadr[this.lid])))
        this.inspect(pairs);
    }
    this.last.set(requested);
    this.measure();this.clock++;
  }
  *apply(pair,mark){
    let end;
    try{
      end=invoke('ik',()=>inverse(0,pair[0],this.cube).concat(inverse(1,pair[1],false)));
    }catch(e){
      this.misses.add(e.message);
      yield mark('reject',e.message,true);
      throw stop;
    }
    let change=0;
    for(const j of moving)change=Math.max(change,abs(this.last[j]-end[j]));
    const count=Math.max(1,Math.ceil(change/.045));
    yield mark('ik',change.toFixed(5)+' rad · ×'+count);
    const origin=count>1?this.last.slice():null;
    for(let j=1;j<=count;j++){
      if(this.clock>=3200)this.misses.add('timeout');
      if(!end.every(Number.isFinite))this.misses.add('invalid command');
      if(this.misses.size){yield mark('reject',[...this.misses].join(' · '),true);throw stop}
      if(this.task==='push'&&invoke('test_push',()=>this.push())){
        yield mark('push','#'+(this.hits.length+1)+' · '+this.clock+' · '+(this.active?'R':'L'));
      }
      const target=j===count?end:end.map((v,k)=>origin[k]+(v-origin[k])*(j/count));
      const lifts=this.lifts.size,arms=this.arms.size,contact=this.touched,hits=this.hits.length;
      invoke('servo_step',()=>this.step(target));
      this.seeing=false;
      yield mark('step',this.clock+' · '+j+'/'+count+' · '+(this.clock/100).toFixed(2)+' s',
        lifts===this.lifts.size&&arms===this.arms.size&&contact===this.touched&&hits===this.hits.length);
      if(lifts!==this.lifts.size||arms!==this.arms.size||contact!==this.touched||hits!==this.hits.length){
        yield mark('contact',this.lifts.size+'/'+this.items.length+' · '+[...this.arms].map(a=>a?'R':'L').join('+')+
          (this.buds?' · '+this.touched:this.task==='push'?' · '+this.hits.map(mm).join(' / '):''),true);
      }
    }
  }
  grade(){
    const d=this.data,t=this.trial.goal[2],p=d.xpos,R=d.xmat,w=this.worst;
    for(const [i,id] of this.items.entries()){
      const k=9*id;
      const c=((R[k]+R[k+4])*cos(t)+(R[k+3]-R[k+1])*sin(t)+R[k+8]-1)/2;
      const err=acos(Math.max(-1,Math.min(1,c)));
      const [x,y,z]=this.target[i];
      const dist=hypot(x-p[3*id],y-p[3*id+1],z-p[3*id+2]);
      w[0]=Math.max(w[0],dist);w[1]=Math.max(w[1],err);
      if(dist>(this.cube?.008:this.buds||this.task==='marker'?.002:.006))this.misses.add('position');
      if(err>(this.cube?5:4)*PI/180)this.misses.add('orientation');
    }
    for(const v of d.qvel.subarray(16))w[2]=Math.max(w[2],abs(v));
    if(w[2]>.08)this.misses.add('moving');
    if(this.leftRight.some(b=>p[3*b+2]<.15))this.misses.add('not withdrawn');
    if(this.buds||this.cube){
      w[3]=Math.max(w[3],abs(d.qpos.at(-1)-(this.cube?PI/2:0)));
      if(w[3]>.055)this.misses.add('hinge');
    }
    this.inspect(this.contacts());
  }
  verdict(){
    const e=this.misses;
    if(!this.worst.every(Number.isFinite))e.add('nonfinite');
    if(this.lifts.size!==this.items.length)e.add('no lift');
    if(this.items.length>1&&this.arms.size!==2)e.add('one hand');
    if(this.cube&&this.turn<1.48)e.add('no bimanual turn');
    if(this.buds&&!this.touched)e.add('no lid contact');
    if(this.task==='push'&&(this.hits.length!==2||this.hits.some(x=>x<.006)||this.excursions.some(x=>x<.015)))e.add('missed push');
    if(!this.data.qpos.every(Number.isFinite)||this.warnings())e.add('physics');
    return {ok:!e.size,errors:[...e].sort(),shots:this.shots,n:this.n,frames:this.clock,worst:this.worst,
      turn:this.turn,hits:this.hits,excursions:this.excursions,peak:this.peak,limit:this.limit,
      arms:[...this.arms].sort(),lifted:[...this.lifts].sort(),time:this.data.time};
  }
}

export function* evaluate(s,record,{onImage,onCommand,planner}={}){
  const mark=(key,value,boundary=false,final=false,observation)=>{
    if(key==='retry')s.retries++;
    if(key==='votes')s.votes={...observation,read:s.shots.length};
    return record(key,value,boundary,final);
  };
  function* read(name){
    yield mark('request',name+' · '+s.clock);
    do{
      yield* nested('hold_camera',s.apply(s.targetPair,mark));
    }while((s.clock-1)%4);
    const rgb=invoke('render',()=>s.snap(name));
    const k=s.clock-1;
    s.shots.push([name,k]);s.frame={rgb,name,k};s.seeing=true;
    onImage?.(name,k,rgb);
    yield mark('image',name+' · '+k+' · '+(name==='top'?'2048 × 1152':'192 × 144'),true);
    return rgb;
  }
  function* drive(pair){
    s.targetPair=pair;s.n++;onCommand?.(pair);
    yield* nested('bounded',s.apply(pair,mark));
  }
  try{
    yield* nested('play',play(s.task==='push'?'jepa':s.task,read,drive,mark,planner));
  }catch(e){
    if(e!==stop){
      if(!['lost grasp','missing RGB','cap'].includes(e.message))throw e;
      s.misses.add(e.message);
      yield mark('reject',e.message,true);
    }
  }
  s.data.ctrl.set(s.last);
  for(let j=1;j<=40;j++){
    invoke('settle',()=>{for(let i=0;i<5;i++)invoke('mj_step',()=>s.mj.mj_step(s.model,s.data))});
    s.settle=j;
    yield mark('settle',j+'/40',j<=20);
    if(j>20){
      invoke('grade',()=>s.grade());
      yield mark('grade',(j-20)+'/20 · '+mm(s.worst[0])+' · '+angle(s.worst[1]),true);
    }
  }
  s.result=invoke('verdict',()=>s.verdict());
  yield mark('result',s.result.ok?'true · '+mm(s.worst[0]):'false · '+s.result.errors.join(' / '),true,true);
}
