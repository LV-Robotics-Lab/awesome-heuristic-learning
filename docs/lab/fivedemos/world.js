import {invoke} from '../calls.js';
// Browser port of Five Demos. See LICENSE.txt. All distances at the policy boundary are mm.
import {noise as normalStream} from '../ant/normal.js';
const {sin,cos,abs,max,min,hypot,PI,atan2}=Math;
export const deg=a=>a*180/PI;
export const rot=(a,x=1,y=0)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)];
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
const controls=([x,y,z,a,r,w])=>[x*.001,y*.001,z*.001,a,r,w*.001,w*.001];
const f=x=>x.toFixed(1);
export function unpack(bytes){
  const n=new DataView(bytes).getUint32(0,true);
  const world=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,n)));
  return {...world,noise:new Float64Array(bytes,8+n)};
}
export class Stop extends Error {}
export class Table {
  constructor(mj,spec,revision){
    this.mj=mj;
    this.spec=spec;
    this.task=spec.task;
    this.rev=revision;
    this.samples=['cube','pods'].includes(this.task)&&['sample','revised'].includes(revision)?12:6;
    this.guard=['revised','slide'].includes(revision);
    const m=this.model=mj.MjModel.from_xml_string(spec.xml);
    this.data=new mj.MjData(m);
    this.bodies={};this.joints={};
    for(let i=0;i<m.nbody;i++)this.bodies[mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,i)]=i;
    for(let i=0;i<m.njnt;i++)this.joints[mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT.value,i)]=m.jnt_qposadr[i];
    this.items={marker:['pen'],pods:['L','R'],cube:['base'],jepa:[...'JEPA'],disturb:[...'JEPA']}[this.task];
    this.reset();
  }
  reset(){
    const {mj,model:m,data:d,spec}=this;
    mj.mj_resetData(m,d);
    this.draw=spec.camera?normalStream(...spec.camera):null;
    this.cursor=0;this.bias={};this.hands=[];this.peaks={};this.starts={};
    this.events=[];this.kick=null;this.moves=0;this.both=false;
    this.slides=[];this.result=null;this.error='';
    for(let i=0;i<m.nu/7;i++){
      const p=[(2*i-1)*165,175,182,0,0,26];
      this.hands.push(p);
      d.qpos.set(controls(p),this.joints['u'+i+'_0']);
      d.ctrl.set(controls(p),i*7);
    }
    if(spec.task==='pods')d.qpos[this.joints.lid_angle]=-1.76;
    mj.mj_forward(m,d);
    for(const k of this.items){this.peaks[k]=0;this.starts[k]=[this.xyz(k),this.yaw(k)]}
    this.step(60);
  }
  destroy(){this.data.delete();this.model.delete()}
  xyz(k){
    const i=3*this.bodies[k],v=this.data.xpos;
    return [1000*v[i],1000*v[i+1],1000*v[i+2]];
  }
  axis(k,col){
    const i=9*this.bodies[k]+col,v=this.data.xmat;
    return [v[i],v[i+3],v[i+6]];
  }
  yaw(k){
    const [x,y]=this.axis(k,0);return atan2(y,x);
  }
  tilt(k,col=2){return deg(Math.acos(min(1,max(-1,this.axis(k,col)[2]))))}
  joint(k){return deg(this.data.qpos[this.joints[k]])}
  disturb(){
    const {spec,model:m,data:d,events}=this,t=d.time,prev=events.at(-1);
    if(prev&&t-prev.start<=.182)prev.mm=max(prev.mm,dist(this.xyz(prev.name),prev.pos));
    if(this.kick){
      if(t>=this.kick.end){
        const i=6*this.bodies[this.kick.name];
        d.xfrc_applied.fill(0,i,i+6);this.kick=null;
      }
      return;
    }
    const j=events.length;
    if(j>=spec.pushes.length)return;
    const [name,when,sign,strength]=spec.pushes[j],pos=this.xyz(name);
    if(when===null){
      if(dist(pos,this.xyz('goal'+name))>8||pos[2]>10||this.xyz('hand0')[2]<49)return;
    }else if(t<when)return;
    this.kick={name,end:t+.052};
    events.push({name,pos,start:t,mm:0});
    const id=this.bodies[name],force=sign*strength*m.body_mass[id]*15.5,a=spec.angles[j];
    d.xfrc_applied.set([force*sin(a),force*cos(a),0,0,0,force*spec.offsets[j]],id*6);
  }
  step(n){
    const {mj,model:m,data:d}=this;
    for(let i=0;i<n;i+=2){
      if(this.task==='disturb')invoke('this.disturb',()=>this.disturb());
      invoke('mj.mj_step',()=>mj.mj_step(m,d));invoke('mj.mj_step',()=>mj.mj_step(m,d));
    }
  }
  noise(scales){
    if(this.draw){this.cursor+=4;return scales.map(s=>s*this.draw())}
    if(this.cursor+4>this.spec.noise.length)throw Error('Sensor noise exhausted');
    return scales.map(s=>s*this.spec.noise[this.cursor++]);
  }
  // A sensing operation advances the world before reading the same noisy pose as Python.
  *see(line,k){
    let x=0,y=0,z=0,s=0,c=0;
    for(let i=1;i<=this.samples;i++){
      invoke('this.step',()=>this.step(2));
      this.bias[k]??=invoke('this.noise',()=>this.noise([.12,.12,.12,.002]));
      const noise=add(invoke('this.noise',()=>this.noise([.50,.50,.50,.009])),this.bias[k]);
      // In the author's stress split both the jitter and the object-specific
      // bias are multiplied by three, after adding them together.
      if(this.spec.scale===3)for(let j=0;j<4;j++)noise[j]*=3;
      const [u,v,h]=this.xyz(k),a=this.yaw(k)+noise[3];
      x+=u+noise[0];y+=v+noise[1];z+=h+noise[2];s+=sin(a);c+=cos(a);
      yield {line,value:`${k}  (${f(x/i)}, ${f(y/i)}, ${f(z/i)}) mm`,end:i===this.samples};
    }
    return [[x/this.samples,y/this.samples],z/this.samples,atan2(s,c)];
  }
  *move(line,xy,z,a,r,w,arm=0){
    if(w<0||w>43||z<6||z>300||xy.some(v=>abs(v)>360))throw new Stop('out of workspace');
    if(++this.moves>140||this.data.time>75)throw new Stop('timeout');
    const from=this.hands[arm],to=[...xy,z,a,r,w];
    const dt=max(.095,hypot(...sub(to,from).slice(0,3))/348,abs(a-from[3])/3.9,abs(r-from[4])/3.1,abs(w-from[5])/120);
    const n=Math.ceil(dt/.004),u0=controls(from),du=sub(controls(to),u0);
    for(let j=1;j<=n+12;j++){
      if(j<=n){
        const t=j===n?1:j*(1/n),a=t*t*(3-2*t);
        this.data.ctrl.set(u0.map((v,i)=>v+a*du[i]),7*arm);
      }
      invoke('this.step',()=>this.step(2));
      const end=j===n+12;
      if(end){
        this.hands[arm]=to;
        for(const k of this.items)this.peaks[k]=max(this.peaks[k],this.xyz(k)[2]);
        if(this.task==='cube'&&!this.both&&this.xyz('base')[2]>45)this.both=invoke('this.held',()=>this.held());
      }
      yield {line,value:`#${this.moves}  z ${f(this.data.ctrl[7*arm+2]*1000)}  gap ${f(this.data.ctrl[7*arm+5]*2000)} mm`,end};
    }
  }
  held(){
    const m=this.model,contacts=this.data.contact,pairs=new Set();
    for(let i=0;i<contacts.size();i++){
      const c=contacts.get(i);
      if(c.dist<=0){
        const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
        pairs.add(a+','+b);pairs.add(b+','+a);
      }
      c.delete();
    }
    contacts.delete();
    return ['top','base'].every((k,i)=>[0,1].every(j=>pairs.has(this.bodies[k]+','+this.bodies['pad'+i+'_'+j])));
  }
  ear(k){
    const rel=this.xyz(k).map((x,i)=>x-30*this.axis(k,1)[i]-this.xyz('case')[i]);
    const [x,y,z]=[0,1,2].map(c=>this.axis('case',c).reduce((sum,v,i)=>sum+v*rel[i],0));
    return [hypot(x-(k==='L'?-15:15),y),abs(z-4),this.tilt(k,1)];
  }
  pen(){
    const [x,y,z]=this.xyz('pen').map((v,i)=>v-72*this.axis('pen',1)[i]-this.xyz('cup')[i]);
    return [hypot(x,y),abs(z-4),this.tilt('pen',1)];
  }
  letters(){
    const worst=fn=>max(...this.items.map(fn));
    return [worst(k=>dist(this.xyz(k),this.xyz('goal'+k))),worst(k=>abs(deg(this.yaw(k)))),
      worst(k=>this.tilt(k)),worst(k=>abs(this.xyz(k)[2]-8))];
  }
  // Only the evaluator has access to exact, settled poses, contacts and lift peaks.
  judge(){
    const {data:d,mj,model:m,task,peaks,moves}=this;
    mj.mj_forward(m,d);
    const metrics={},fail=this.error?[this.error]:[];
    const check=(name,v,lim)=>{metrics[name]=+v.toFixed(5);if(!(v>=0&&v<=lim))fail.push(name)};
    // The warning vector belongs to MjData. Only its element copies are ours.
    const warnings=d.warning;
    let solver=!d.qpos.every(Number.isFinite);
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i);solver||=!!w.number;w.delete();
    }

    if(solver)fail.push('solver');
    if(this.hands.some((_,i)=>this.xyz('hand'+i)[2]<55))fail.push('tool not clear');
    if(task==='jepa'||task==='disturb'){
      const [xy,yaw,tilt,z]=this.letters();
      check('xy_mm',xy,4);check('yaw_deg',yaw,4);check('tilt_deg',tilt,3);check('z_error_mm',z,1);
      if(min(...Object.values(peaks))<45)fail.push('missing lift');
      if(task==='disturb'){
        const ds=this.events.map(e=>e.mm);
        metrics.pushes_mm=ds.map(x=>+x.toFixed(2));
        if(ds.length!==2||min(...ds)<12)fail.push('missing perturbation');
      }
    }else if(task==='cube'){
      if(!this.both)fail.push('two-gripper hold');
      const [p,a]=this.starts.base;
      check('turn_error_deg',abs(this.joint('twist')-90),3);
      check('base_deg',abs(deg(this.yaw('base'))-deg(a)),4);
      check('base_mm',hypot(...sub(this.xyz('base'),p)),4);
      check('tilt_deg',this.tilt('base'),3);
    }else if(task==='marker'){
      const [xy,z,tilt]=this.pen();
      check('tip_mm',xy,11);check('bottom_error_mm',z,3);check('tilt_deg',tilt,8);
      if(peaks.pen<160)fail.push('missing lift');
    }else{
      for(const k of this.items){
        const [xy,z,tilt]=this.ear(k);
        check(k+'_tip_mm',xy,3.6);check(k+'_depth_error_mm',z,1.6);check(k+'_tilt_deg',tilt,8);
        if(peaks[k]<85)fail.push('missing lift');
      }
      check('lid_deg',abs(this.joint('lid_angle')),3);
    }
    return this.result={task,seed:this.spec.seed,revision:this.rev,ok:!fail.length,fail,metrics,sim_s:+d.time.toFixed(3),moves};
  }
}
