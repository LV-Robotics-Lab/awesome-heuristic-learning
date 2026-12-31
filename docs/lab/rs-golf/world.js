// Match the observable order and any-step success checks in robosuite 1.5.2,
// including the delayed relative-object cache for PickPlace and NutAssembly.
import {assets} from './assets.js';
import {relative} from './algebra.js';
import {osc} from './osc.js';
import {invoke} from '../calls.js';

const xyz=(a,id)=>a.slice(3*id,3*id+3);
const quat=(a,id)=>[a[4*id+1],a[4*id+2],a[4*id+3],a[4*id]];
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dist=(a,b)=>Math.hypot(...minus(a,b));
const active={'rs-Lift':'cube_main','rs-Stack':'cubeA_main',
  'rs-PickPlaceCan':'Can_main','rs-NutAssemblySquare':'SquareNut_main'};

export async function world(task,signal){
  const {cfg,meshes,start,load}=await assets(task,signal);
  const lift=task==='rs-Lift',stack=task==='rs-Stack',can=task==='rs-PickPlaceCan',nut=task==='rs-NutAssemblySquare';
  const body=name=>{
    const i=cfg.bodies.indexOf(name);
    if(i<0)throw Error('Missing Panda body '+name);
    return i;
  };
  const item=body(active[task]),wrist=body('robot0_right_hand');
  const B=stack?body('cubeB_main'):-1,peg=nut?body('peg1'):-1;
  const bins=can?['Milk_main','Bread_main','Cereal_main','Can_main'].map(body):null;
  const nuts=nut?[item,body('RoundNut_main')]:null;
  const posts=nut?[peg,body('peg2')]:null;
  let mj,m,d,arm,seed,site,cube,previous,geoms,pads,goal;
  const current=()=>xyz(d.xpos,item);
  const eef=()=>xyz(d.site_xpos,site);
  const target=()=>stack?xyz(d.xpos,B):goal;
  const opening=()=>d.qpos[7]-d.qpos[8];

  function compile(shape){
    mj?.close();
    mj=load(shape);m=mj.model;d=mj.data;cube=shape;
    site=m.siteID('gripper0_right_grip_site');
    if(site<0||m.siteID('robot0_right_center')<0)throw Error('Missing Panda site');
    arm=osc(mj,site,cfg.base);
    geoms=Array.from({length:m.ngeom},(_,i)=>m.geomName(i));
    pads=[1,2].map(j=>geoms.indexOf('gripper0_right_finger'+j+'_pad_collision'));
    if(pads.includes(-1))throw Error('Missing Panda pads');
  }

  function reset(next){
    const values=start(next),k=cfg.nq+cfg.nv;
    // Lift samples the three half-sizes independently. Compile the real MJCF
    // at this size so inertia, distances and broadphase bounds all follow it.
    if(!mj||(lift&&seed!==next))compile(lift?values.slice(k,k+3):null);
    seed=next;
    mj.mj_resetData();
    let at=k+(lift?3:0);
    for(const part of cfg.extra){
      const id=body(part);
      m.body_pos.set(values.subarray(at,at+3),3*id);
      m.body_quat.set(values.subarray(at+3,at+7),4*id);
      at+=7;
    }
    if(at!==values.length)throw Error('Panda reset parameters');
    // Robot.reset() loads the arm controller before writing the initial
    // finger positions. Its first new_update flag is false. This one cached
    // inertia is therefore measured with both slide joints at qpos0.
    d.qpos.set(values.subarray(0,7));
    mj.mj_forward();
    const initialMass=mj.fullMass().slice();
    d.qpos.set(values.subarray(0,m.nq));
    mj.mj_forward();
    d.qacc_warmstart.set(values.subarray(m.nq,k));
    arm.reset(initialMass);previous=null;
    const center=xyz(d.site_xpos,m.siteID('robot0_right_center'));
    if(dist(center,cfg.base)>1e-13)throw Error('Unexpected Panda base');
    goal=nut?xyz(d.xpos,peg):can?new Float64Array([.1975,.4025,.86]):lift?new Float64Array([...current().slice(0,2),.8+.04]):null;
    return observe();
  }

  function observe(){
    // step2 leaves body and site transforms at the instant immediately before
    // integration. The two qpos readings already include that integration.
    const hand=eef(),p=current();
    const head=[...hand,...quat(d.xquat,wrist),d.qpos[7],d.qpos[8]];
    const pose=[...p,...quat(d.xquat,item)];
    let rest;
    if(lift)rest=[...pose,...minus(p,hand)];
    if(stack){
      const q=xyz(d.xpos,B);
      rest=[...pose,...q,...quat(d.xquat,B),...minus(q,p),...minus(p,hand),...minus(q,hand)];
    }
    if(can||nut){
      rest=[...invoke('relative_pose',()=>relative(head,previous)),...pose];
      previous=pose;
    }
    const o=new Float64Array([...head,...rest]);
    if(o.length!==cfg.no)throw Error('Panda observation shape');
    return o;
  }

  function contacts(){
    const hits=[],which=[false,false];
    let stacked=false;
    for(const [g,h,gap] of mj.contacts()){
      if(m.geom_bodyid[g]!==item&&m.geom_bodyid[h]!==item)continue;
      const i=m.geom_bodyid[g]===item?h:g,j=m.geom_bodyid[i];
      if(stack&&j===B)stacked=true;
      const pad=pads.indexOf(i);
      if(pad>=0)which[pad]=true;
      if(pad>=0||geoms[i].startsWith('gripper0_')){
        const existing=hits.find(x=>x.i===i);
        if(existing)existing.gap=Math.min(existing.gap,gap);
        else hits.push({i,pad,gap,body:j});
      }
    }
    return {hits,which,grasp:which[0]&&which[1],stacked};
  }

  function grade(touch){
    const p=current(),h=eef();
    if(lift)return {success:p[2]>.8+.04,height:p[2]};
    if(stack){
      const z=p[2]>.8+.04;
      return {success:z&&touch.stacked&&!touch.grasp,height:p[2],
        xy:Math.hypot(p[0]-target()[0],p[1]-target()[1]),lifted:z};
    }
    // The original single-object environment checks every body, including
    // those it cleared to [10,10,10] at reset, then ORs the flags.
    let success=false,detail;
    for(const [i,id] of (can?bins:nuts).entries()){
      const q=xyz(d.xpos,id),distance=dist(q,h),reach=1-Math.tanh(10*distance);
      let inside,xy;
      if(can){
        const x=.1-((i===0||i===2)?.39/2:0),y=.28-(i<2?.49/2:0);
        inside=x<q[0]&&q[0]<x+.39/2&&y<q[1]&&q[1]<y+.49/2&&.8<q[2]&&q[2]<.8+.1;
        xy=Math.hypot(q[0]-goal[0],q[1]-goal[1]);
      }else{
        const post=xyz(d.xpos,posts[i]),dx=Math.abs(q[0]-post[0]),dy=Math.abs(q[1]-post[1]);
        inside=dx<.03&&dy<.03&&q[2]<.82+.05;xy=Math.hypot(dx,dy);
      }
      if(id===item)detail={height:q[2],inside,distance,reach,xy};
      if(inside&&reach<.6)success=true;
    }
    return {success,...detail};
  }

  const baseRotation=()=>stack?quat(d.xquat,B):null;
  return {reset,observe,contacts,grade,current,eef,target,opening,baseRotation,
    step1:()=>mj.mj_step1(),step2:()=>mj.mj_step2(),
    clip:raw=>Float64Array.from(raw,x=>Math.max(-1,Math.min(1,x))),
    get arm(){return arm},get model(){return m},get data(){return d},get mj(){return mj},
    get visual(){
      const draw=cfg.display.map(s=>s.name==='cube_g0_vis'?{...s,size:Array.from(cube)}:s);
      return {actors:{draw,meshes,bodies:cfg.bodies,item,B,peg}};
    },
    close(){mj?.close()}};
}
