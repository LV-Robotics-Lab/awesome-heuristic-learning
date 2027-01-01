import {painted,coatings,extraStarts,armPlans} from './paint.js';
import {manifest} from './plans.js';
import {slot,isLook} from './trials.js?v=look1';
import {lookStarts} from './looks.js';
import {physics,fixed,exact} from '../jepa2265/simulation.js';
import {Scene as Base} from '../jepa2265/scene.js';

// The source patch changes only the width and angle of an initial pose
// or relocation. All contact tests, timing, state updates and scoring are
// those of the same Brian environment as the other two comparison programs.
export class Scene extends Base {
  checkShift(){
    if(this.meta.span==='orig')return super.checkShift();
    const {shift,trigger,poses,from_x:offset,span}=this.meta;
    const n=shift.block,p=this.xy(n);
    const near=['L','R'].map(arm=>{
      const [x,y,z]=this.tip(arm);
      return [Math.hypot(p[0]-x,p[1]-y),z];
    }).sort(([x,h],[y,k])=>x-y||h-k);
    const [distance,z]=near[0];
    let target;
    if(!this.shifts.length){
      if(!(distance<trigger+60&&z>40&&z<300))return;
      const scale=span==='plus'?29:24;
      const [dx,dy]=shift.new_offset;
      target=[poses[n][0]-scale*offset+scale*dx,80+scale*dy];
    }else{
      if(!(p[1]<-45&&this.z(n)<8&&(z>50||distance>90)))return;
      const sign=poses[n][0]>0?-1:1;
      const others=[...'JEPA'].filter(k=>k!==n).map(k=>this.xy(k));
      let gap=-1;
      search:for(const [x0,x1,y0,y1] of [[140,265,158,176],[160,270,176,190]]){
        for(let i=0;i<64;i++){
          const x=sign*this.policy.random(x0,x1),y=this.policy.random(y0,y1);
          const clear=Math.min(...others.map(([u,v])=>Math.hypot(x-u,y-v)));
          if(clear>gap){target=[x,y];gap=clear}
          if(gap>=102)break search;
        }
      }
    }
    const yaw=this.policy.random(-Math.PI,Math.PI);
    this.shifts.push({step:this.steps,name:n,target,yaw});
    this.hand={n,target,yaw,start:this.steps};
  }
}

async function startRow(task,slot,signal){
  const files=JSON.parse(await fixed(new URL('files.json',import.meta.url),manifest,signal));
  const extra=Object.hasOwn(armPlans,slot.plan);
  const {name,size,sha}=isLook(slot.plan)?lookStarts:extra?extraStarts:files[task].starts;
  const response=await fetch(new URL(name,import.meta.url),{signal});
  if(!response.ok)throw Error('Starts HTTP '+response.status);
  const b=await exact(response.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
  const groups=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
  return (extra?groups[task]:groups)[slot.plan][slot.index];
}

export async function open(mj,options,signal,program){
  const {task,layout}=options;
  const pick=slot(layout);
  if(!pick||task!==pick.task)throw Error('Trial mismatch');
  const [sim,row,code]=await Promise.all([
    physics(mj,import.meta.url,task,manifest,signal),startRow(task,pick,signal),program
  ]);
  const m=sim.model,meta=sim.meta;
  if(m.opt.timestep!==.002||m.nu!==14||m.ncam!==3)throw Error('Unexpected scene');
  if(isLook(pick.plan)){
    // Only visual materials and lamp gains differ. The packed poses and
    // per-seed random draws below are identical across the four settings.
    const {t,arm,q,m:gain}=row[4],mode=options.arm;
    const desk=mode==='all'||mode==='table',room=mode==='all'||mode==='other';
    if(desk&&!t||room&&(!arm||!q||!gain))throw Error('Missing appearance draw');
    meta.look={t:desk?t:null,arm:room?arm:null,q:room?q:null,m:room?gain:1};
    const ids=new Set(painted[task]);
    let walls=0,tables=0;
    for(const shape of meta.shapes){
      let rgb;
      if(ids.delete(shape.i))rgb=meta.look.arm;
      else if(shape.name==='table'){rgb=meta.look.t;tables++}
      else if(shape.name.startsWith('wall_')){rgb=meta.look.q;walls++}
      if(rgb)shape.color.splice(0,4,...rgb.map(Math.fround),1);
    }
    if(ids.size||tables!==1||walls!==3)throw Error('Room geometry mismatch');
  }else if(Object.hasOwn(coatings,options.arm)){
    // Change the same visible geoms as Brian's ARM_COLORS override. Both
    // cameras read these colours before they create their draw buffers.
    const ids=new Set(painted[task]);
    const rgba=[...coatings[options.arm].map(Math.fround),1];
    for(const shape of meta.shapes){
      if(ids.delete(shape.i))shape.color.splice(0,4,...rgba);
    }
    if(ids.size)throw Error('PiPER arm geometry mismatch');
  }
  const [seed,props,fixedPose,extra]=row;
  const [density,friction,cameras,trigger,state]=code.modelDraws(seed,meta.skip,
    meta.density.length,m.ngeom,m.ncam);
  if(meta.fixture!==null){
    m.body_pos.set(fixedPose.slice(0,2),3*meta.fixture);
    m.body_quat.set(fixedPose.slice(2),4*meta.fixture);
  }
  const masses=m.body_mass,inertia=m.body_inertia,mu=m.geom_friction,xyz=m.cam_pos;
  meta.density.forEach((id,i)=>{
    masses[id]*=density[i];
    for(let j=0;j<3;j++)inertia[3*id+j]*=density[i];
  });
  for(let i=0;i<m.ngeom;i++)mu[3*i]*=friction[i];
  for(let i=0;i<m.ncam;i++)for(let j=0;j<2;j++)xyz[3*i+j]+=cameras[2*i+j];
  mj.mj_setConst(m,sim.data);
  meta.qpos.splice(16,props.length,...props);
  meta.seed=seed;meta.trigger=trigger;meta.span=isLook(pick.plan)?'wide':Object.hasOwn(armPlans,pick.plan)?'orig':pick.plan;meta.index=pick.index;
  meta.poses=Object.fromEntries(meta.objects.map(k=>[k,null]));
  if(task==='cube_turn')meta.poses.cube=extra;
  if(task==='airpods_insertion')meta.mate_side=extra;
  if(task==='jepa_perturbation'){
    const [block,offset,position,dx,dy]=extra;
    meta.poses[block]=[position];
    meta.shift={block,new_offset:[dx,dy]};
    meta.from_x=offset;
    meta.rng=state;
  }
  return {sim,code};
}
