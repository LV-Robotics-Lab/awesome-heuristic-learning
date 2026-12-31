// Environment and judge outside the controller. The only values sent back to
// Python after reset are camera pixels. No object coordinates or scores enter.
import {invoke} from '../calls.js';
const pushes=[[1.45,2.59],[6.51,8.76],[15.51,17.78],[23.81,25.85]];
const gates=[324,774,1189,1600];
const items={tracking:['J'],jepa:[...'JEPA'],cube:['cube'],marker:['navy','red']};
const deg=x=>x*180/Math.PI;
const round=(v,n=2)=>Number(v.toFixed(n));
const sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]];
const norm2=v=>Math.hypot(v[0],v[1]);
const index=keys=>Object.fromEntries(keys.map((k,i)=>[k,i]));

export class Scene {
  constructor(sim,task,controller,active){
    this.task=task;
    this.sim=sim;
    this.active=active;
    this.code=controller;
    const {model:m,data:d}=sim;
    this.bodies=index(m.body);
    this.sites=index(m.sites);
    this.names=items[task];
    this.ids=this.names.map(x=>this.bodies[x]);
    this.home=new Float64Array(d.ctrl.length);
  }
  reset(seed,shifted,layout=null){
    const {data:d,model:m,e}=this.sim;
    e.reset();
    this.home.set(d.ctrl);
    this.seed=seed;
    const random=this.code.reset(this.active,layout?0:seed,shifted,this.home);
    const delta=layout?.delta||random;
    if(layout){
      if(layout.key!==seed||this.task!=='jepa'||random!==null)throw Error('Mismatched reset');
      d.qpos.set(layout.qpos);
    }else this.names.forEach((x,i)=>{
      const j=m.joints[x+'_free'][0];
      for(let a=0;a<2;a++)d.qpos[j+a]+=delta[i][a];
    });
    e.forward();
    this.offsets=delta.flat().map(v=>round(1000*v,6));
    this.start=this.ids.map(k=>Array.from(d.xpos.slice(3*k,3*k+3)));
    this.max=this.ids.map(()=>0);
    this.times=[];this.triggers=[];this.cycles=[];this.holds=[];
    this.waiting=true;this.lift=false;this.dual=false;this.turned=false;
    this.at=0;this.pressure=0;this.tick=0;this.error='';this.ok=null;
  }
  observe(){
    this.times.push(round(this.sim.data.time));this.waiting=true;
  }
  apply(target){
    const {model:m,data:d}=this.sim;
    if(target.length!==14||!target.every(Number.isFinite))throw Error('Invalid PiPER action');
    if(this.active&&this.waiting&&target.some((v,i)=>v!==this.home[i])){
      this.triggers.push(round(d.time));this.waiting=false;
    }
    for(let i=0;i<14;i++)d.ctrl[i]=Math.min(m.ctrlrange[i*2+1],Math.max(m.ctrlrange[i*2],target[i]));
  }
  force(){
    const {data:d,model:m}=this.sim,t=d.time;
    const b=this.bodies.J,start=6*b;
    d.force.fill(0,start,start+6);this.pressure=0;
    const n=pushes.findIndex(([a,z])=>a<=t&&t<z);
    if(n<0||d.xpos[3*b+2]>=.045)return;
    // tracking.csv specifies the external perturbation only. At each 1 ms
    // substep its target is interpolated again against live position and speed.
    const trace=this.code.trace;
    while(this.at+1<trace.length&&trace[this.at+1][0]<=t)this.at++;
    const p=trace[this.at],q=trace[this.at+1];
    const speed=m.joints.J_free[1];
    const x=p[3]+(q[3]-p[3])/(q[0]-p[0])*(t-p[0]);
    const y=p[4]+(q[4]-p[4])/(q[0]-p[0])*(t-p[0]);
    const ax=1900*(x-d.xpos[3*b])-75*d.qvel[speed];
    const ay=1900*(y-d.xpos[3*b+1])-75*d.qvel[speed+1];
    const scale=Math.min(1,38/Math.max(1e-8,Math.hypot(ax,ay)));
    d.force[start]=m.mass[b]*ax*scale;
    d.force[start+1]=m.mass[b]*ay*scale;
    this.pressure=n+1;
  }
  advance(){
    const {e}=this.sim;
    for(let k=0;k<20;k++){
      if(this.task==='tracking')invoke('Scene._push',()=>this.force());
      invoke('mj_step',e.step);
    }
    invoke('mj_forward',e.forward);
    this.tick++;
  }
  body(name){
    const i=3*this.bodies[name];
    return this.sim.data.xpos.subarray(i,i+3);
  }
  site(name){
    const i=3*this.sites[name];
    return this.sim.data.sites.subarray(i,i+3);
  }
  letters(){
    const error_mm={},angle_deg={},r=this.sim.data.xmat;
    let aligned=0;
    for(const k of 'JEPA'){
      error_mm[k]=round(1000*Math.hypot(...sub(this.body(k),this.site('goal_'+k))));
      const j=9*this.bodies[k],v=.5*(r[j]+r[j+4]+r[j+8]-1);
      angle_deg[k]=round(deg(Math.acos(Math.max(-1,Math.min(1,v)))));
      if(error_mm[k]<18&&angle_deg[k]<15)aligned++;
    }
    return {error_mm,angle_deg,aligned};
  }
  cube(){
    const {model:m,data:d}=this.sim;
    return {turn_deg:round(deg(d.qpos[m.joints.turn[0]]),3),center_z_mm:round(1000*this.body('cube')[2])};
  }
  markers(){
    const center=this.body('cup'),r=this.sim.data.xmat,i=9*this.bodies.cup;
    const inside=name=>{
      const [x,y,z]=sub(this.site(name),center);
      return [0,1,2].map(j=>r[i+j]*x+r[i+j+3]*y+r[i+j+6]*z);
    };
    const in_cup={};
    for(const k of this.names){
      let lo=inside(k+'_foot'),hi=inside(k+'_cap');
      if(hi[2]<lo[2])[hi,lo]=[lo,hi];
      const span=Math.max(hi[2]-lo[2],1e-6);
      const cross=lo.map((v,j)=>v+(.092-lo[2])*(hi[j]-v)/span);
      in_cup[k]=r[i+8]>.93&&lo[2]>.002&&lo[2]<.042&&hi[2]>.103&&
        Math.max(norm2(cross),norm2(lo))<.027;
    }
    return {in_cup};
  }
  metrics(){
    if(this.task==='cube')return this.cube();
    if(this.task==='marker')return this.markers();
    return this.letters();
  }
  contacts(){
    const {e,model}=this.sim;
    let left=false,right=false;
    for(let i=0;i<e.ncon();i++){
      const a=model.body[e.contact(i,0)],b=model.body[e.contact(i,1)];
      if((a==='cube'&&b.startsWith('L_link'))||(b==='cube'&&a.startsWith('L_link')))left=true;
      if((a==='layer'&&b.startsWith('R_link'))||(b==='layer'&&a.startsWith('R_link')))right=true;
      if(left&&right)return true;
    }
    return false;
  }
  judge(){
    const {model:m,data:d}=this.sim;
    for(let j=0;j<this.ids.length;j++)this.max[j]=Math.max(this.max[j],d.xpos[3*this.ids[j]+2]);
    if(this.task==='tracking'){
      this.lift||=this.body('J')[2]>.022;
      if(gates.includes(this.tick)){
        const u=invoke('metrics',()=>this.letters());
        this.cycles.push([this.lift,u.aligned,u.error_mm.J,u.angle_deg.J]);
        this.lift=false;
      }
    }else if(this.task==='cube'){
      const angle=deg(d.qpos[m.joints.turn[0]]);
      if(this.body('cube')[2]>.100&&invoke('touch',()=>this.contacts())&&10<angle&&angle<84)this.dual=true;
      if(this.dual&&angle>80)this.turned=true;
    }
  }
  hold(){
    const u=invoke('metrics',()=>this.metrics());
    let pass;
    if(this.task==='tracking')pass=u.aligned===4&&(this.active||
      this.cycles.length===4&&this.cycles.every(([lift,n])=>lift&&n===4));
    if(this.task==='jepa')pass=Math.min(...this.max)>.022&&u.aligned===4;
    if(this.task==='marker')pass=Math.min(...this.max)>.12&&Object.values(u.in_cup).every(Boolean);
    if(this.task==='cube')pass=this.turned&&Math.abs(u.turn_deg-90)<5&&Math.abs(u.center_z_mm-28.5)<2&&
      norm2(sub(this.body('cube'),this.start[0]))<.05;
    this.holds.push(pass);
    return pass;
  }
  verdict(){
    const {e,data}=this.sim;
    const cycles=this.task!=='tracking'||(this.cycles.length===4&&this.cycles.every(([lift,n])=>lift&&n===4));
    this.ok=!this.error&&cycles&&this.holds.length===5&&this.holds.every(Boolean)&&
      e.warnings()===0&&data.qpos.every(Number.isFinite);
    return this.ok;
  }
  report(){
    if(this.ok===null)throw Error('Run not yet scored');
    return {task:this.task,seed:this.seed,pass_trial:this.ok,offsets:this.offsets,initial_mm:this.start.map(p=>p.map(x=>round(1000*x,3))),
      max_z_mm:this.max.map(x=>round(1000*x)),end:this.metrics(),cycles:this.cycles,dual:this.dual,
      rgb_times:this.times,trigger_s:this.triggers,duration_s:round(this.sim.data.time),
      holds:this.holds,warnings:this.sim.e.warnings(),error:this.error};
  }
}
