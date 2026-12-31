// Copula Lab's sim/eval.py, translated for the official MuJoCo 4.2.0 WASM API.
// All pass/fail comparisons use unrounded values. The policy sees only q,v,p,M.
import {invoke,nested} from '../calls.js';
import {Policy,dist} from './policy.js';

const {abs,acos,atan2,hypot,min,max,PI}=Math;
const deg=x=>x*180/PI;
const round=(x,n)=>Number(x.toFixed(n));
const finite=a=>a.every(Number.isFinite);
const near=(a,b,i)=>hypot(a[3*i]-b[0],a[3*i+1]-b[1],a[3*i+2]-b[2]);
const dataRows=(array,size,n)=>Array.from({length:n},(_,i)=>array.subarray((19+i)*size,(20+i)*size));
const errors=['','arm collision','arm touched cup','arm touched case'];
const HOLD=175;

// A positive event stores (object index, finger bit) plus 1. Bit 0/1 is the
// left gripper, 2/3 the right. A non-finger link still counts as touching.
function events(mj,m,{task,goals,hinged}){
  const id=name=>mj.mj_name2id(m,mj.mjtObj.mjOBJ_GEOM.value,name);
  const finger=new Uint8Array(m.ngeom);
  ['L7','L8','R7','R8'].forEach((name,i)=>{finger[id(name)]=1<<i});
  const bodies=m.geom_bodyid,lookup=new Int16Array(m.ngeom*m.ngeom);
  const n=goals.length+(task==='cube');
  for(let a=0;a<m.ngeom;a++)for(let b=0;b<m.ngeom;b++){
    const ra=bodies[a],rb=bodies[b];
    if(ra<1||ra>18)continue;
    let code=0;
    if((ra<=9&&10<=rb&&rb<=18)||(ra>=10&&1<=rb&&rb<=9))code=-1;
    if(task==='marker'&&rb===21)code=-2;
    if(task==='pods'&&rb===20)code=-3;
    if(hinged&&rb===21)code=-4;
    if(19<=rb&&rb<19+n)code=1+16*(rb-19)+finger[a];
    if(code)lookup[a*m.ngeom+b]=lookup[b*m.ngeom+a]=code;
  }
  return {lookup,caps:[id('cap0'),id('cap1')],floor:id('floor'),stem:id('contact'),liner:id('liner')};
}

export class Trial {
  constructor(mj,scene,ui){
    this.mj=mj;this.scene=scene;this.ui=ui;
    this.n=scene.goals.length;
    this.cube=scene.task==='cube';this.marker=scene.task==='marker';
    this.bud=scene.task==='pods';this.perturb=scene.task==='disturb';
    const m=this.model=mj.MjModel.from_xml_string(scene.xml);
    try{
      if(m.opt.timestep!==.002||m.nu!==14||m.nq!==16+this.n*7+this.cube+(scene.hinged?1:0))throw Error('Unexpected PiPER workcell');
      this.rules=events(mj,m,scene);
      this.data=new mj.MjData(m);
      this.reset();
    }catch(e){this.destroy();throw e}
  }
  destroy(){this.data?.delete();this.model.delete()}
  reset(){
    const {mj,model:m,data:d,scene,n,cube}=this;
    mj.mj_resetData(m,d);
    const policy=this.agent=scene.agent?scene.agent(scene,this.ui.keys,m,d):new Policy(scene,this.ui.keys);
    for(let i=0;i<2;i++)d.qpos.set([...policy.home[i],.035,-.035],8*i);
    mj.mj_forward(m,d);
    this.initial=this.positions().map(row=>row.slice());
    if(cube)this.startOffset=this.offset();
    this.record={seed:scene.seed,passed:false};
    this.result=null;
    this.contacts=new Array(n).fill(0);this.maxlift=new Array(n).fill(0);
    this.mask=new Array(n+cube).fill(0);
    this.insertion=new Array(n).fill(null);
    this.lidContact=false;this.recovered=false;this.kickTime=null;this.delay=scene.kick?.[3];
    this.clearance=Infinity;
    this.step=this.stable=this.turnSteps=this.drift=this.peakSpeed=this.slip=0;
  }
  positions(){return dataRows(this.data.xpos,3,this.n)}
  rotations(){return dataRows(this.data.xmat,9,this.n)}
  offset(){
    const a=this.data.xmat,b=19*9,c=20*9;
    const column=i=>a[b+i]*a[c+1]+a[b+3+i]*a[c+4]+a[b+6+i]*a[c+7];
    return atan2(column(2),column(1));
  }
  maxError(goals=this.scene.goals){return max(...this.positions().map((p,i)=>dist(p,goals[i])))}
  fail(reason){
    this.result={...this.record,reason,seconds:round(this.data.time,3)};
    return this.result;
  }

  forceTarget(){
    if(this.kickTime===null)return null;
    const target=this.scene.kick[2],a=(19+target)*6,F=this.data.xfrc_applied;
    return F[a]!==0||F[a+1]!==0?'JEPA'[target]:null;
  }

  disturb(p){
    const {data:d,model,scene,agent,step:k}=this;
    const [placed,approach,target,,x,y]=scene.kick;
    const idx=19+target;
    if(this.kickTime==null&&agent.phase==='approach'&&agent.i===approach&&--this.delay===0){
      this.before=p[target].slice();
      if(placed&&dist(this.before,scene.goals[target])>.006)return this.fail('push target not placed');
      const mass=model.body_mass[idx];
      d.xfrc_applied.set([x*mass/.019,y*mass/.019],idx*6);
      this.kickTime=k;
      if(scene.force){
        const [fx,fy]=d.xfrc_applied.subarray(idx*6,idx*6+2);
        return 'JEPA'[target]+' · ('+fx.toFixed(3)+', '+fy.toFixed(3)+') N';
      }
      return 'JEPA'[target]+' · '+k;
    }
    if(this.kickTime!=null&&k===this.kickTime+55){
      d.xfrc_applied.fill(0,idx*6,idx*6+2);
      return '0 N';
    }
    if(this.kickTime!=null&&k===this.kickTime+180){
      const deviation=hypot(p[target][0]-this.before[0],p[target][1]-this.before[1]);
      Object.assign(this.record,{push_mm:round(1000*deviation,2),push_target:placed?'placed':'active',
        push_index:target,push_step:this.kickTime});
      this.contacts[target]=0;this.maxlift[target]=0;
      return 'JEPA'[target]+' · '+this.record.push_mm+' mm';
    }
    return null;
  }

  checkSolver(){
    const d=this.data;
    // Each warning element is an owned copy. The warning vector is borrowed.
    const warnings=d.warning;
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i),bad=w.number;
      w.delete();
      if(bad)return this.fail('solver warning');
    }
    if(!finite(d.qpos)||!finite(d.qvel)||!finite(d.qacc)||!finite(d.xpos)||!finite(d.xmat)||!Number.isFinite(d.time))
      return this.fail('non-finite state');
    if(this.agent.phase==='recover')this.recovered=true;
  }

  measure(){
    const {data:d,model:m,rules:r,mask,agent,marker}=this;
    mask.fill(0);
    let touching=false,floor=0,seated=false;
    // The 4.2 bindings return *copies* of the vector and of each contact.
    const contacts=d.contact,force=d.efc_force,count=d.ncon;
    try{
      for(let i=0;i<count;i++){
        const c=contacts.get(i),a=c.geom1,b=c.geom2,addr=c.efc_address;
        c.delete();
        const event=r.lookup[a*m.ngeom+b];
        // Dong's sim/eval.py adds a passive hinge. Touching the lid only
        // counts when an arm touches it with the bud within 4 mm of the goal.
        if(event===-4){
          if(!this.lidContact&&near(d.xpos,this.scene.goals[0],19)<.004)this.lidContact=true;
          continue;
        }
        if(event<0)return this.fail(errors[-event]);
        if(event){
          touching=true;
          if(addr>=0&&force[addr]>.002)mask[(event-1)>>4]|=(event-1)&15;
        }
        if(marker&&(a===r.floor||b===r.floor)){
          const cap=a===r.floor?b:a;
          if(cap===r.caps[0])floor|=1;
          if(cap===r.caps[1])floor|=2;
        }
        if(this.bud&&((a===r.stem&&b===r.liner)||(b===r.stem&&a===r.liner)))seated=true;
      }
    }finally{contacts.delete()}
    this.touching=touching;this.floor=floor;this.seated=seated;
    const pos=d.xpos,R=d.xmat;
    if(this.cube){
      if(mask[0]===3&&mask[1]===12&&agent.phase==='turn'){
        this.turnSteps++;
        if(near(pos,this.initial[0],19)>.004||R[19*9+8]<.995)return this.fail('unstable base');
      }
    }else for(let i=0;i<this.n;i++){
      const bits=mask[i];
      if(bits===3||bits===12){
        this.contacts[i]++;
        this.maxlift[i]=max(this.maxlift[i],pos[(19+i)*3+2]-this.initial[i][2]);
      }
      if(marker){
        if(bits&(i===0?12:3))return this.fail('wrong arm on marker');
        if(!bits&&this.insertion[i]===null&&R[(19+i)*9+6]>.995&&near(pos,this.scene.goals[i],19+i)<.005)
          this.insertion[i]=this.step-1;
      }
    }
  }

  settle(){
    const d=this.data,q=d.qpos;
    if(this.touching||min(q[6],-q[7],q[14],-q[15])<.033)return this.fail('not released');
    if(this.marker&&this.floor!==3)return this.fail('marker off cup floor');
    const p=this.positions();
    for(const i of [8,9,17,18])for(const obj of p)this.clearance=min(this.clearance,near(d.xpos,obj,i));
    if(this.clearance<.065)return this.fail('not retracted');
    if(!this.stable){this.rest=q.slice(16);this.settled=p.map(x=>x.slice())}
    for(let j=16;j<q.length;j++)this.drift=max(this.drift,abs(q[j]-this.rest[j-16]));
    for(let i=0;i<p.length;i++)this.slip=max(this.slip,dist(p[i],this.settled[i]));
    for(const v of d.qvel.subarray(16))this.peakSpeed=max(this.peakSpeed,abs(v));
    if(this.drift>.0015||this.peakSpeed>.04)return this.fail('not settled');
    this.stable++;
  }

  judge(){
    const {record:r,data:d,model:m}=this;
    // v3 RGB evaluates the final pose against the inferred socket (agent.g).
    // Keep the physical target available for a separate readout.
    const scene=this.agent.scoringGoals?{...this.scene,goals:this.agent.scoringGoals}:this.scene;
    const R=this.rotations(),p=this.positions(),error=this.maxError(scene.goals);
    if(this.agent.scoringGoals&&this.bud)r.physical_error_mm=round(1000*this.maxError(),3);
    Object.assign(r,{seconds:round(d.time,3),max_error_mm:round(error*1000,3),
      clearance_mm:round(1000*this.clearance,2),drift_mm:round(1000*this.slip,6)});
    if(this.cube){
      const a=d.qpos.at(-1)-m.qpos0.at(-1),theta=this.offset();
      Object.assign(r,{degrees:round(deg(a),3),dual_steps:this.turnSteps,initial_deg:round(deg(this.startOffset),3),
        remaining_deg:round(abs(deg(theta)),3)});
      if(abs(this.startOffset+PI/2)>1e-5||abs(theta)>PI/180)return this.fail('right layer not restored');
      if(!(a>=PI/2&&a<1.68&&this.turnSteps>=540&&error<.004&&R[0][8]>.995))
        return this.fail('face turn or bimanual grip');
    }else{
      const lift=min(...this.maxlift),grip=min(...this.contacts);
      Object.assign(r,{min_lift_mm:round(lift*1000,2),min_grip_steps:grip});
      if(grip<200||lift<.05)return this.fail('missing two-finger lift');
      if(this.marker){
        if(R.some(x=>x[6]<.995)||error>.005||p.some(x=>abs(x[2]-.066)>.001))return this.fail('marker not upright in cup');
        if(this.insertion.includes(null)||this.insertion[0]>=this.insertion[1])return this.fail('missing sequential insertion');
        Object.assign(r,{insertion_steps:this.insertion.slice(),upright:this.n});
      }else if(this.bud){
        if(scene.hinged){
          r.lid_contact=this.lidContact;
          r.lid_gap_deg=round(deg(abs(d.qpos.at(-1)-1.94)),3);
          if(!r.lid_contact||r.lid_gap_deg>4)return this.fail('lid not closed by arm after insertion');
        }
        const yaw=atan2(-R[0][1],R[0][4]),delta=abs(scene.goals[0][3]-yaw);
        if(!this.seated)return this.fail('stem not touching well floor');
        r.tilt_deg=round(deg(acos(min(1,R[0][6]))),4);
        r.yaw_error_deg=round(deg(delta),4);
        if(error>.004||R[0][6]<.998||delta>.06||abs(p[0][2]-scene.goals[0][2])>.001)
          return this.fail('earbud not seated');
      }else{
        r.yaw_error_deg=round(deg(max(...R.map(a=>abs(atan2(a[3],a[0]))))),4);
        if(error>.006||R.some(x=>x[0]<.998||x[8]<.998))return this.fail('letter pose');
        if(this.perturb&&(this.kickTime==null||!(r.push_mm>=25)||!(scene.kick[0]||this.recovered)))
          return this.fail('missing disturbance or recovery');
      }
    }
    r.passed=true;
    this.result=r;
  }

  *tick(){
    if(this.result)return true;
    const {mj,data:d,model:m,agent,ui}=this,L=ui.keys;
    const p=this.positions(),M=this.rotations();
    if(agent.capture)yield* agent.capture(d,this.step);
    if(this.perturb){
      const event=invoke('disturb',()=>this.disturb(p));
      // Keep checks and force changes on the evaluator line. Do not attach
      // an idle disturbance check to the following policy operation.
      const target=this.forceTarget();
      if(!this.result)yield {line:L.push,value:event??
        (target?target+' · '+(this.step-this.kickTime+1)+' / 55':'0 N')};
    }
    if(!this.result){
      const ctrl=yield* nested(agent.entry||'Policy.step',agent.step(d.qpos,d.qvel,p,M));
      invoke('ctrl.set',()=>d.ctrl.set(ctrl));
      if(!finite(d.ctrl))this.fail('non-finite command');
      yield {line:L.write,value:'L '+d.ctrl[6].toFixed(4)+' · R '+d.ctrl[13].toFixed(4)+' m'};
    }
    if(!this.result){
      invoke('mj_step',()=>mj.mj_step(m,d));this.step++;
      invoke('checkSolver',()=>this.checkSolver());
      yield {line:L.physics,value:d.time.toFixed(3)+' s · '+d.ncon};
    }
    if(!this.result){
      invoke('measure',()=>this.measure());
      yield {line:L.contact,value:'['+this.mask.join(', ')+']'};
    }
    if(!this.result&&agent.phase==='done'){
      invoke('settle',()=>this.settle());
      yield {line:L.hold,value:this.stable+' / '+HOLD};
      if(!this.result&&this.stable>=HOLD)invoke('judge',()=>this.judge());
    }
    if(!this.result&&this.step>=5000+3600*(this.n+(this.scene.hinged?1:0)))this.fail('timeout');
    if(this.result)yield {line:L.judge,value:ui.verdict(this.result)};
    return !!this.result;
  }
}
