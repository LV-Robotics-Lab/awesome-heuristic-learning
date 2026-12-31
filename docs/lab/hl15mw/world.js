// Port of the active EnvPool v1.4.0 Meta-World reset, motion and info.success
// branches. Copyright 2026 Garena Online Private Limited, Apache 2.0. The
// dense reward is not an input to any program and is not computed here.
import {compile} from './model.js';
import {spec} from './settings.js';
import {invoke} from '../calls.js';

// std::mt19937 followed by libc++ generate_canonical<double,53>.
// The Mac release consumes two 32-bit words per real, including fixed spans.
export function uniform(seed){
  const table=new Uint32Array(624);
  table[0]=seed;
  for(let i=1;i<624;i++){
    const z=table[i-1];
    table[i]=Math.imul(z^(z>>>30),1812433253)+i;
  }
  let cursor=624;
  function word(){
    if(cursor===624){
      for(let i=0;i<624;i++){
        const v=(table[i]&0x80000000)|(table[(i+1)%624]&0x7fffffff);
        table[i]=table[(i+397)%624]^(v>>>1)^((v&1)?0x9908b0df:0);
      }
      cursor=0;
    }
    let z=table[cursor++];
    z^=z>>>11;z^=(z<<7)&0x9d2c5680;z^=(z<<15)&0xefc60000;z^=z>>>18;
    return z>>>0;
  }
  return (a,b)=>a+(b-a)*((word()+4294967296*word())/18446744073709551616);
}
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const distance=(a,b)=>Math.hypot(...delta(a,b));
const pick=(array,i)=>Array.from(array.subarray(3*i,3*i+3));

export class Sawyer {
  constructor(mj,task){
    this.mj=mj;this.task=task;this.def=spec[task];
    const m=this.model=compile(mj,task);
    this.data=new mj.MjData(m);
    this.body0=m.body_pos.slice();
    this.site0=m.site_pos.slice();
    this.ids=new Map();
    for(let i=0;i<m.neq;i++)if(m.eq_type[i]===mj.mjtEq.mjEQ_WELD.value)
      m.eq_data.set([0,0,0,0,0,0,-1,0,0,0,5],11*i);
    this.forward();
  }
  id(type,name){
    const key=type+'/'+name;
    if(!this.ids.has(key))this.ids.set(key,this.mj.mj_name2id(this.model,this.mj.mjtObj['mjOBJ_'+type].value,name));
    return this.ids.get(key);
  }
  body(name){return pick(this.data.xpos,this.id('BODY',name))}
  site(name){return pick(this.data.site_xpos,this.id('SITE',name))}
  geom(name){return pick(this.data.geom_xpos,this.id('GEOM',name))}
  setBody(name,xyz){
    const id=this.id('BODY',name);if(id>=0)this.model.body_pos.set(xyz,3*id);
  }
  setSite(name,xyz){
    const id=this.id('SITE',name);if(id>=0)this.model.site_pos.set(xyz,3*id);
  }
  setObject(vec,j=9){
    const d=this.data;
    d.qpos.set(vec,j);d.qvel.fill(0,j,j+6);
    this.forward();
  }
  forward(){invoke('mj_forward',()=>this.mj.mj_forward(this.model,this.data))}
  integrate(){for(let i=0;i<5;i++)invoke('mj_step',()=>this.mj.mj_step(this.model,this.data))}
  sample(seed){
    const {task,def:f}=this,rng=uniform(seed);
    const min=task==='BinPicking'?0:task==='BoxClose'?.25:['PickPlaceWall','Basketball'].includes(task)?.15:.1;
    for(;;){
      const r=Array.from({length:f.dim},(_,i)=>rng(f.min[i],f.max[i]));
      if(!min||Math.hypot(r[0]-r[3],r[1]-r[4])>=min)return r;
    }
  }
  goalSite(){
    this.setSite(this.task==='Assembly'||this.task==='Disassemble'?'pegTop':'goal',this.goal);
  }
  reset(seed){
    const {model:m,data:d,task,def:f}=this;
    m.body_pos.set(this.body0);m.site_pos.set(this.site0);
    this.mj.mj_resetData(m,d);this.forward();
    for(let i=0;i<50;i++){
      d.mocap_pos.set(f.hand);d.mocap_quat.set([1,0,1,0]);
      d.ctrl.set([-1,1]);this.integrate();
    }
    const r=this.sample(seed),p=r.slice(0,3),q=r.slice(3);
    this.random=r;
    this.goal=q;
    const obj=(a=p)=>this.setObject(a);
    switch(task){
      case 'Assembly':
        obj();this.setBody('peg',add(q,[0,0,-.05]));this.setSite('pegTop',q);
        break;
      case 'Disassemble':
        this.goal=add(p,[0,0,.15]);
        this.setBody('peg',add(p,[0,0,.03]));this.setSite('pegTop',add(p,[0,0,.08]));
        this.forward();obj();break;
      case 'Basketball':
        this.setBody('basket_goal',q);this.forward();
        this.goal=this.site('goal');obj([p[0],p[1],f.obj[2]]);
        this.setSite('goal',this.goal);break;
      case 'BinPicking':
        obj([p[0],p[1],this.body('obj')[2]]);this.goal=this.body('bin_goal');break;
      case 'BoxClose':
        this.setBody('boxbody',[q[0],q[1],this.body('boxbody')[2]]);
        this.integrate();obj([p[0],p[1],f.obj[2]]);this.setSite('goal',q);break;
      case 'PickPlaceWall':
        obj();this.setSite('goal',q);break;
      case 'PegInsertSide':
        obj();this.setBody('box',q);this.goal=add(q,[.03,0,.13]);this.setSite('goal',this.goal);break;
      case 'StickPush':
      case 'StickPull': {
        const push=task==='StickPush';
        this.goal=[q[0],q[1],push?this.site('insertion')[2]:.02];
        obj([p[0],p[1],.02]);this.setObject([0,push?0:.09],16);this.setSite('goal',this.goal);break;
      }
      case 'ShelfPlace': {
        const shelf=add(q,[0,0,-.3]),z=this.body('obj')[2];
        this.setBody('shelf',shelf);this.forward();
        this.goal=add(pick(m.site_pos,this.id('SITE','goal')),shelf);
        obj([p[0],p[1],z]);this.setSite('goal',this.goal);break;
      }
      default:throw Error('Unknown Meta-World task');
    }
    this.goalSite();this.forward();
    this.k=0;this.lastAction=null;this.first=0;this.open=0;this.release=null;
    this.status=this.measure();
  }
  control(command){
    const d=this.data,f=this.def,target=d.mocap_pos;
    for(let i=0;i<3;i++){
      const dx=Math.fround(limit(command[i],-1,1)*Math.fround(.01));
      target[i]=limit(target[i]+dx,f.low[i],f.high[i]);
    }
    d.mocap_quat.set([1,0,1,0]);
    d.ctrl.set([command[3],-command[3]]);
    if(command[3]<0&&this.lastAction?.[3]>0)this.release=this.k+1;
    this.lastAction=command;
  }
  motion(){
    invoke('DoSimulation',()=>this.integrate());
    this.k++;
    invoke('PositionTargetSites',()=>this.goalSite());
    this.forward();
  }
  grade(){
    const score=this.status=invoke('success',()=>this.measure());
    if(score.ok&&!this.first)this.first=this.k;
    if(score.ok&&this.lastAction[3]<0)this.open++;
    return score;
  }
  tcp(){return add(this.site('leftEndEffector'),this.site('rightEndEffector')).map(n=>n*.5)}
  grip(){return limit(distance(this.body('rightclaw'),this.body('leftclaw'))/.1,0,1)}
  obsPoint(){
    switch(this.task){
      case 'Assembly':case 'Disassemble':return this.site('RoundNut-8');
      case 'Basketball':return this.body('bsktball');
      case 'BoxClose':return this.body('top_link');
      case 'PickPlaceWall':return this.geom('objGeom');
      case 'PegInsertSide':return this.site('pegGrasp');
      case 'StickPush':case 'StickPull':return this.body('stick');
      default:return this.body('obj');
    }
  }
  measure(){
    const obj=this.obsPoint(),goal=this.goal,grip=this.grip();
    const make=(ok,gap,check,extra={})=>({ok,gap,check,obj,grip,...extra});
    switch(this.task){
      case 'Assembly':{
        const [x,y,z]=delta(goal,this.site('RoundNut')),r=Math.hypot(x,y);
        return make(r<.02&&z>0,r,'r < .02 ∧ Δz > 0',{depth:z});
      }
      case 'Disassemble':return make(obj[2]>goal[2],goal[2]-obj[2],'z > goal');
      case 'Basketball':{
        const gap=Math.hypot(obj[0]-goal[0],obj[1]-goal[1],2*(obj[2]-.3));
        return make(gap<=this.def.radius,gap,'d₁₁₂ ≤ .08');
      }
      case 'BoxClose':{
        const gap=distance(obj,goal);return make(gap<.08,gap,'d < .08');
      }
      case 'PegInsertSide':{
        const [x,y,z]=delta(this.site('pegHead'),goal),gap=Math.hypot(x,2*y,2*z);
        return make(gap<=.07,gap,'d₁₂₂ ≤ .07');
      }
      case 'StickPush':{
        const grasp=distance(add(obj,[.015,0,0]),this.tcp())<.02&&grip>0&&obj[2]-.01>.02;
        const slot=add(this.site('insertion'),[0,.09,0]),gap=distance(slot,goal);
        return make(grasp&&gap<=.12,gap,'grasp ∧ d ≤ .12',{grasp,slot});
      }
      case 'StickPull':{
        const slot=this.site('insertion'),gap=distance(slot,goal);
        const [x,y,z]=delta(this.site('stick_end'),slot);
        const inserted=x>=0&&Math.abs(y)<=.04&&Math.abs(z)<=.06;
        return make(inserted&&gap<=.12,gap,'inserted ∧ d ≤ .12',{inserted,slot,tipOffset:[x,y,z]});
      }
      default:{
        const radius=this.task==='BinPicking'?.05:.07;
        const gap=distance(obj,goal);return make(gap<=radius,gap,'d ≤ '+radius);
      }
    }
  }
  close(){this.data.delete();this.model.delete()}
}
