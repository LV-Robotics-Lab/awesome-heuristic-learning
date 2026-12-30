// Environment only. Neither the selected task nor this state is passed to
// the program. Units are millimetres and radians unless the name says deg.
import {invoke} from '../calls.js';
const letters=[...'JEPA'];
const degrees=r=>r*180/Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const gap=([x,y],[a,b])=>Math.hypot(x-a,y-b);
const seat=30+Math.sqrt(7**2-4.5**2);

export class Scene{
  constructor(sim,policy){
    this.sim=sim;this.policy=policy;this.meta=sim.meta;
    this.d=sim.data;this.m=sim.model;
    this.objects=Object.keys(this.meta.poses);
    this.id=Object.fromEntries(this.meta.groups.map((name,i)=>[name,i]));
    this.robot=this.meta.groups.map(name=>/^[LR]_/.test(name));
    const props=[...this.objects];
    if('cube' in this.id)props.push('face');
    if('case' in this.id)props.push('lid');
    this.prop=this.meta.groups.map(name=>props.includes(name));
  }
  reset(){
    this.sim.reset();this.policy.reset(this.meta);
    this.frames=[0,0,0];this.samples=[];this.steps=0;
    this.lift=Object.fromEntries(this.objects.map(n=>[n,0]));
    this.shifts=[];this.hand=null;this.dual=false;this.high=0;
    this.verdict=null;
  }
  x(name){return this.d.xpos[this.id[name]*3]*1000}
  y(name){return this.d.xpos[this.id[name]*3+1]*1000}
  z(name){return this.d.xpos[this.id[name]*3+2]*1000}
  axis(name,k){return this.d.xmat[this.id[name]*9+k]}
  angle(n){return Math.atan2(this.axis(n,3),this.axis(n,0))}
  xy(n){return [this.x(n),this.y(n)]}
  joint(name){return this.d.qpos[this.meta.joints[name][0]]}
  tip(arm){
    const n=arm+'_link6';
    return [this.x(n)+128*this.axis(n,2),this.y(n)+128*this.axis(n,5),this.z(n)+128*this.axis(n,8)];
  }
  local(n,reference){
    const a=this.angle(reference),c=Math.cos(a),s=Math.sin(a);
    const dx=this.x(n)-this.x(reference),dy=this.y(n)-this.y(reference);
    return [dx*c+dy*s,dy*c-dx*s];
  }
  // The supplied disturbance is an external hand. It can move one letter
  // twice. Both triggers use the poses produced by the preceding steps.
  checkShift(){
    const {shift,trigger,poses,from_x:offset}=this.meta,n=shift.block,p=this.xy(n);
    const tips=['L','R'].map(k=>this.tip(k)).map(t=>[gap(p,t),t[2]]);
    tips.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const [dist,h]=tips[0];
    let target;
    if(!this.shifts.length){
      if(!(dist<trigger+60&&h>40&&h<300))return;
      const [dx,dy]=shift.new_offset;
      target=[poses[n][0]-24*offset+24*dx,80+24*dy];
    }else{
      if(!(p[1]<-45&&this.z(n)<8&&(h>50||dist>90)))return;
      const other=letters.filter(k=>k!==n).map(k=>this.xy(k)),sign=poses[n][0]>0?-1:1;
      let best=-1;
      seek:for(const [x0,x1,y0,y1] of [[140,265,158,176],[160,270,176,190]]){
        for(let i=0;i<64;i++){
          const candidate=[sign*this.policy.random(x0,x1),this.policy.random(y0,y1)];
          const distance=Math.min(...other.map(o=>gap(candidate,o)));
          if(distance>best){target=candidate;best=distance}
          if(best>=102)break seek;
        }
      }
    }
    const yaw=this.policy.random(-.65,.65);
    this.shifts.push({step:this.steps,name:n,target,yaw});
    this.hand={n,target,yaw,start:this.steps};
  }
  carry(){
    const hand=this.hand,{n,target,yaw,start}=hand;
    const t=(this.steps-start)*.002;
    let [x,y]=this.xy(n),away=1-ease(t/.3),lift=0;
    if(t>=.3){
      if(!hand.grab){
        hand.grab=[x,y,this.angle(n)];hand.duration=.3+gap(target,hand.grab)/600;
      }
      const u=(t-.3)/hand.duration,a=ease(u),[x0,y0,theta]=hand.grab;
      x=x0+a*(target[0]-x0);y=y0+a*(target[1]-y0);
      lift=24*clamp(Math.min(5*u,5*(1-u)));
      away=ease((t-.3-hand.duration)/.3);
      if(!hand.placed){
        const half=(theta+a*(yaw-theta))/2;
        const joint=this.m.body_jntadr[this.id[n]],v=this.m.jnt_dofadr[joint];
        this.d.qpos.set([x/1000,y/1000,(6+lift)/1000,Math.cos(half),0,0,Math.sin(half)],this.m.jnt_qposadr[joint]);
        this.d.qvel.fill(0,v,v+6);
        hand.placed=u>=1;
      }
    }
    if(hand.placed&&away>=1){this.d.mocap_pos.set([0,-.3,-.6]);this.hand=null}
    else this.d.mocap_pos.set([x/1000,y/1000+.7*away,(6+lift)/1000+.14*away]);
    this.sim.refresh();
    return [n,x,y];
  }
  step(){
    this.sim.mj.mj_step(this.m,this.d);
    this.steps++;
  }
  held(pairs,arm,name){
    const shape=this.m.body_geomadr[this.id[name]];
    return [7,8].every(finger=>[0,1].some(i=>{
      const pad=this.meta.names[arm+'_pad'+finger+'_'+i];
      return pairs.some(([a,b])=>a===pad&&b===shape||b===pad&&a===shape);
    }));
  }
  observe(){
    for(const n of this.objects)this.lift[n]=Math.max(this.lift[n],this.z(n));
    if(this.meta.task==='cube_turn'&&Math.abs(this.joint('turn')-Math.PI/2)<.12){
      this.high=Math.max(this.high,this.z('cube'));
      if(this.z('cube')>70){
        const pairs=invoke('contacts',()=>this.sim.contacts());
        if(this.held(pairs,'L','cube')&&this.held(pairs,'R','face'))this.dual=true;
      }
    }
  }
  metrics(){
    const task=this.meta.task;
    if(task==='jepa'||task==='jepa_perturbation'){
      const errors=letters.map((n,i)=>gap(this.xy(n),[i*90-135,-75]));
      const angles=letters.map(n=>Math.abs(degrees(this.angle(n))));
      return {mm:Math.max(...errors),deg:Math.max(...angles),shifts:this.shifts.length};
    }
    if(task==='cube_turn')return {bimanual:this.dual,turn:degrees(this.joint('turn')),turn_z:this.high,z:this.z('cube')};
    if(task==='marker_insertion')return {black_z:this.z('black'),red_z:this.z('red')};
    const [x,y]=this.local('bud','case'),[mx,my]=this.local('mate','case'),side=this.meta.mate_side;
    return {x:x+15*side,y,z:this.z('bud'),lid:degrees(this.joint('lid')),
      mate:Math.hypot(mx-15*side,my),mate_side:side,lean:degrees(Math.acos(Math.min(1,this.axis('bud',7))))};
  }
  target(u){
    switch(this.meta.task){
      case 'jepa':case 'jepa_perturbation':
        return u.mm<5&&u.deg<5&&letters.every(n=>this.lift[n]>50&&Math.abs(this.z(n)-6)<1&&this.axis(n,8)>.99)
          &&(!this.meta.shift||u.shifts===2);
      case 'cube_turn':
        return Math.abs(90-u.turn)<5&&u.bimanual&&this.axis('cube',8)>.99&&Math.abs(u.z-28.5)<2&&
          gap(this.xy('cube'),this.meta.poses.cube)<10;
      case 'marker_insertion':
        return this.axis('cup',8)>.99&&['black','red'].every(n=>Math.hypot(...this.local(n,'cup'))<26&&
          this.z(n)>64&&this.z(n)<74&&this.axis(n,7)>.96&&this.lift[n]>155);
      case 'airpods_insertion':{
        const [x,y]=this.local('mate','case');
        return Math.max(Math.abs(u.x),Math.abs(u.y),Math.abs(x-15*u.mate_side),Math.abs(y))<2.5&&
          ['bud','mate'].every(n=>Math.abs(this.z(n)-seat)<1&&this.axis(n,7)>.99)&&
          Math.abs(u.lid)<5&&this.lift.bud>60;
      }
    }
  }
  finish(){
    invoke('mj_forward',()=>this.sim.mj.mj_forward(this.m,this.d));
    const u=this.metrics(),target=invoke('task checks',()=>this.target(u));
    const bodies=this.m.geom_bodyid,pairs=invoke('contacts',()=>this.sim.contacts());
    const touch=pairs.some(([a,b])=>this.robot[bodies[a]]&&this.prop[bodies[b]]||this.robot[bodies[b]]&&this.prop[bodies[a]]);
    const clear=!touch&&this.tip('L')[2]>120&&this.tip('R')[2]>120;
    const stable=this.d.qpos.every(Number.isFinite)&&this.d.qvel.subarray(16).every(x=>Math.abs(x)<.05);
    const warnings=this.sim.warnings();
    return this.verdict={success:target&&clear&&stable&&!warnings,frames:this.frames.slice(),
      steps:this.steps,seconds:+this.d.time.toFixed(3),stable,...u,clear,target,warnings};
  }
}
