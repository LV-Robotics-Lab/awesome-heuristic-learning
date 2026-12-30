// Shared live MuJoCo environment. Never weld, copy a goal into a body,
// prescribe a rigid-body trajectory or alter a piece after initialization.
import {invoke} from '../calls.js';
const {abs,hypot,atan2,PI,cos,sin}=Math;
const gap=(x,y)=>hypot(x[0]-y[0],x[1]-y[1]);
const finite=(d)=>d.qpos.every(Number.isFinite)&&d.qvel.every(Number.isFinite)&&d.qacc.every(Number.isFinite);

export function targets(hands,cube){
  if(hands.length!==2||hands.some(h=>!h.every(Number.isFinite)||h.length!==(cube?5:6)))throw Error('Invalid gripper packet');
  return hands.flatMap(h=>{
    const [x,y,z,a,r,w]=cube?[...h.slice(0,3),0,h[3],h[4]]:h;
    return [x,y,z,a,r,w/2,w/2];
  });
}
export class Contact {
  constructor(mj,scene){
    this.mj=mj;this.scene=scene;
    const {task,pieces}=scene;
    this.task=task;this.cube=task==='cube';this.bud=task==='bud';
    const m=this.model=mj.MjModel.from_xml_string(scene.xml);
    try{
      this.data=new mj.MjData(m);
      this.ids={};
      for(let i=0;i<m.nbody;i++)this.ids[mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,i)]=i;
      this.bodies=pieces.map(p=>this.ids[p.name]);
      this.goals=pieces.map(p=>p.goal);
      this.q=this.bodies.map(i=>m.jnt_qposadr[m.body_jntadr[i]]);
      if(m.nu!==14||m.opt.timestep!==.002||this.q.some(i=>i<14))throw Error('Unexpected model');
      const names=pieces.map(p=>p.name);
      if(this.cube)names.push('face');
      if(this.bud)names.push('lid');
      this.parts=names;this.piece=new Int16Array(m.ngeom);this.piece.fill(-1);
      this.finger=new Uint8Array(m.ngeom);
      const pads=['L0','L1','R0','R1'];
      for(let i=0;i<m.ngeom;i++){
        const pad=pads.indexOf(mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i));
        if(pad!==-1)this.finger[i]=1<<pad;
        this.piece[i]=names.findIndex(k=>this.ids[k]===m.geom_bodyid[i]);
      }
      this.reset();
    }catch(e){this.destroy();throw e}
  }
  reset(){
    const {mj,model:m,data:d,scene}=this;
    mj.mj_resetData(m,d);
    d.qpos.set(targets(scene.home,this.cube&&!scene.cheng));d.ctrl.set(d.qpos.subarray(0,14));
    if(this.bud)d.qpos[d.qpos.length-1]=scene.open??-1.85;
    mj.mj_forward(m,d);
    this.start=this.poses().map(p=>p.slice(0,3));
    this.peak=this.start.map(()=>0);this.grip=this.start.map(()=>false);
    this.mask=this.parts.map(()=>0);
    this.turning=0;this.cap=false;this.stable=0;this.tick=0;
    this.pushes=[];this.pending=false;this.manual=false;this.active=null;
    this.passed=null;this.warning=false;this.final=null;this.placed=0;this.loadedAt=0;this.inspectedAt=0;
    this.present=this.poses();this.drift=[];
  }
  destroy(){this.data?.delete();this.model.delete()}
  get hinge(){return this.bud||this.cube?this.data.qpos.at(-1):null}
  poses(){
    // Read the newly integrated coordinates, not the pre-integration xmat.
    // Last four entries are the local Y column and Z-up projection.
    const q=this.data.qpos;
    return this.q.map(i=>{
      const w=q[i+3],x=q[i+4],y=q[i+5],z=q[i+6];
      return [q[i],q[i+1],q[i+2],atan2(2*(w*z+x*y),1-2*(y*y+z*z)),
        2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),1-2*(x*x+y*y)];
    });
  }
  observe(){
    const poses=this.poses();
    return this.cube?poses[0].slice(0,2):[poses.map((p,i)=>[...p.slice(0,4),...this.goals[i]]),this.hinge];
  }
  queue(){
    if(this.final)return;
    this.pending=true;this.manual=true;
  }
  pulse(){
    const event=this.scene.pushes.find(e=>e.tick===this.tick);
    if(!event&&!this.pending)return;
    const {index,a}=event??{index:0,a:this.pushes.length%2?.5:-.78};
    const id=this.bodies[index];
    const force=this.model.body_mass[id]*(event?.strength??20);
    this.data.xfrc_applied.set([cos(a)*force,sin(a)*force],6*id);
    this.active={tick:this.tick,index,force,origin:this.poses()[index].slice(0,2),moved:0};
    this.pushes.push(this.active);
    if(!event)this.pending=false;
    return this.active;
  }
  step(){
    // At 50 Hz each command is held for exactly ten integration steps.
    const {mj,model:m,data:d}=this;
    for(let i=0;i<10;i++)invoke('mj_step',()=>mj.mj_step(m,d));
    this.tick++;
    this.present=this.poses();
  }
  loads(){
    // Sample active pad loads at the last substep of a command. Each embind
    // contact plus its vector is an owned copy in the 4.2.0 binding.
    const {data:d,mask,piece,finger}=this;
    mask.fill(0);
    const contacts=d.contact,f=d.efc_force;
    try{
      for(let i=0;i<d.ncon;i++){
        const c=contacts.get(i),a=c.geom1,b=c.geom2,address=c.efc_address;
        c.delete();
        if(address<0||f[address]<=.002)continue;
        if(finger[a]&&piece[b]>=0)mask[piece[b]]|=finger[a];
        if(finger[b]&&piece[a]>=0)mask[piece[a]]|=finger[b];
      }
    }finally{contacts.delete()}
    this.loadedAt=this.tick;
    return mask;
  }
  release(){
    this.data.xfrc_applied.fill(0);this.active=null;
  }
  health(){
    if(!finite(this.data))return false;
    const warnings=this.data.warning;
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i),n=w.number;
      w.delete();
      if(n)return false;
    }
    return true;
  }
  inspect(){
    this.inspectedAt=this.tick;
    const {task,mask,present:p}=this;
    if(!this.health())this.warning=true;
    for(const push of this.pushes){
      if(this.tick-push.tick<=10)push.moved=Math.max(push.moved,gap(p[push.index],push.origin));
    }
    this.drift=p.map((o,i)=>gap(o,this.cube?this.start[i]:this.goals[i]));
    for(let i=0;i<p.length;i++){
      this.peak[i]=Math.max(this.peak[i],p[i][2]);
      const pinched=(mask[i]&3)===3||(mask[i]&12)===12;
      if(pinched&&p[i][2]>(task==='marker'?.12:.045))this.grip[i]=true;
    }
    if(this.cube&&mask[0]===3&&mask[1]===12&&p[0][2]>.1&&this.hinge>PI/18&&this.hinge<4*PI/9)this.turning++;
    if(this.bud&&mask.at(-1)!==0)this.cap=true;
    this.placed=p.filter((o,i)=>this.placedAt(o,i)).length;
    const fine=this.placed===p.length&&(!this.bud||this.hinge>=-.08)&&mask.every(x=>!x);
    this.stable=fine?this.stable+1:0;
  }
  placedAt(o,i){
    const [x,y,z,yaw,ux,uy,uz,up]=o;
    if(this.cube)return abs(this.hinge-PI/2)<.08&&abs(z-.033)<.003&&up>.985&&this.drift[i]<.012;
    if(this.task==='marker'){
      const [gx,gy]=this.goals[i];
      const radial=t=>hypot(x+ux*t-gx,y+uy*t-gy);
      const end=z-.077*uz;
      return uz>.65&&end>=-.001&&end<.016&&radial(-.077)<.035&&radial((.078-z)/uz)<.031&&z+.077*uz>.093;
    }
    if(this.bud)return this.drift[i]<.008&&abs(z-.0475)<.004&&uz>.95;
    return this.drift[i]<=.0085&&abs(yaw)<=.103&&abs(z-.010)<.002&&up>.985;
  }
  judge(){
    const {cube,bud,scene}=this;
    const lifted=this.grip.every(Boolean);
    const moved=this.pushes.filter(p=>p.moved>.004).length>=scene.pushes.length;
    const reason=this.warning?'solver':!lifted?'grip':cube&&this.turning<10?'turn':
      bud&&!this.cap?'lid-contact':bud&&this.hinge<-.08?'lid':
      !moved?'push':this.stable<5?'pose':'ok';
    this.passed=reason==='ok';
    this.final={task:this.task,seed:scene.seed,ticks:this.tick,passed:this.passed,reason,
      placed:this.placed,turning:this.turning,cap:this.cap,stable:this.stable,
      hinge:this.hinge,peak:this.peak.slice(),grip:this.grip.slice(),drift:this.drift.slice(),
      shifts:this.pushes.map(p=>p.moved),manual:this.manual};
    return this.final;
  }
}
