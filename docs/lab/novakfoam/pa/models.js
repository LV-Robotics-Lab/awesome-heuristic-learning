import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {decode} from '../../vendor/mj315/compact.js';
import {verified} from '../../upstream.js';
import {bridge,patch,shape,buffer} from '../../novak101/models.js?v=foam1';
import {anchor} from '../assets.js';
import {asset,getSpec} from './assets.js';
import {camera} from '../sensor.js?v=pa9';

async function first(spec,signal){
  const [{meta,payload},extra]=await Promise.all([anchor(signal),asset('foam.bin',signal,spec.extra)]);
  if(meta.model!==spec.base)throw Error('SO-101 base revision');
  const base=await verified(decode(payload,meta),spec.base);
  const b=bridge(base,spec,extra);
  return verified(b,spec.starts[100].model);
}

export async function physics(signal,{fast=true,armDot=true}={}){
  const [spec,e]=await Promise.all([getSpec(signal),solver(signal,fast)]);
  if(armDot)e.arm64_dot();
  const base=await first(spec,signal);
  const mat=spec.textures.map(([start,w,h])=>({pixels:base.subarray(start,start+w*h*3),w,h}));
  let sim,scene,sensor,cfg,seed,step=0,image=null,imageAt=-1,mask=null,firstStep=true,info;
  async function prepare(layout){
    if(!Number.isInteger(layout)||!Object.hasOwn(spec.starts,layout))throw Error('SO-101 layout out of range');
    const group=spec.starts[layout];
    if(!sim||seed!==layout){
      let model=base;
      if(group.delta){
        const delta=await asset('starts/'+layout+'.bin',signal,group.delta);
        model=base.slice();
        patch(model,delta);
        await verified(model,group.model);
      }
      sim?.model.delete();sim=null;
      sim=world(e,model);cfg=group;seed=layout;
      const m=sim.model;
      if(m.nq!==20||m.nv!==18||m.nu!==6||m.opt.timestep!==.002||m.nbody!==10||m.ngeom!==59)throw Error('SO-101 model dimensions');
      // Both fields are part of the stock MJB storage. pack.py captures the
      // alignment of the matching release. Check all six limits before writing.
      const {forceOffset,limitOffset,limitsN}=spec.scene,d=sim.data;
      d.force=new Float64Array(e.memory.buffer,d.xmat.byteOffset+forceOffset,6);
      m.ranges=new Float64Array(e.memory.buffer,m.dof_frictionloss.byteOffset+limitOffset,12);
      if(!limitsN.flat().every((v,i)=>m.ranges[i]===v))throw Error('Unexpected SO-101 actuator limits');
      if(!scene){
        scene=shape(m,spec.scene);
        scene.quads=spec.scene.quads;
        scene.pa=true;
        sensor=camera(scene,mat);
      }
      scene.parts.find(g=>g.name==='EPE').pos[2]=group.boardZ;
    }
    step=0;firstStep=true;image=null;imageAt=-1;mask=null;
    sim.mj_resetData();
    // Restore after an interrupted slip. The simulator owns these fields,
    // including the reduced clamping force during the very first failed pick.
    const m=sim.model;
    m.ranges.set(spec.scene.limitsN.flat());
    info={seed,xml:cfg.xml,names:scene.names,dt:m.opt.timestep,samples:sensor.samples,
      limits:spec.scene.limitsN,friction:[...m.dof_frictionloss],stick:cfg.stick,numbers:cfg.numbers};
    return info;
  }
  function setup(){
    // Inspect the reset model without carrying a forward solve or its
    // contact warm start into run_episode's initial 200 physics steps.
    sim.mj_forward();
    const pose=sample();
    sim.mj_resetData();
    return {pose,textures:mat.map(({pixels,w,h})=>({pixels:pixels.slice(),w,h}))};
  }
  function snap(){
    if(imageAt!==step){
      sim.mj_fwdPosition();
      image=sensor.render(sim.renderState,cfg);
      imageAt=step;
    }
    return image;
  }
  function advance(q,n,range){
    if(range){
      if(![.48,.001].includes(range[1])||range[0]!==-range[1])throw Error('Invalid jaw limit');
      sim.model.ranges.set(range,10);
    }
    const d=sim.data;
    if(!Number.isInteger(n)||n<=0||n>200)throw Error('Invalid substep count');
    if(firstStep){
      if(n!==200)throw Error('Expected the 200-step settling period');
      d.qpos.set(q);firstStep=false;
    }
    d.ctrl.set(q);
    for(let i=1;i<n;i++)sim.mj_step();
    // Native mj_step updates Cartesian fields before integrating qpos. The
    // camera reads those fields. Recompute them in a separate display data
    // block so an observation can never affect contacts or the warm start.
    sim.renderState.qpos.set(d.qpos);
    sim.renderState.time=d.time;
    sim.mj_step();
    step+=n;
    if(e.warning())throw Error('MuJoCo physics warning');
  }
  const host={
    evolve(array,count){
      buffer(array,a=>{
        advance(a.subarray(0,6),count,a.subarray(152,154));
        const d=sim.data;
        a.set(d.qpos,6);a.set(d.xpos,26);a.set(d.xmat,56);
        a.set(d.force,146);a[154]=d.time;
        if(!Number.isFinite(d.force[5])||Math.abs(d.force[5])>a[153]+1e-9)throw Error('Invalid jaw feedback');
      });
    },
    initial(array){buffer(array,a=>a.set(sim.data.qpos))},
    photograph(array){buffer(array,a=>a.set(snap()),'u8')},
    overlay(array){mask=buffer(array,a=>a.slice(),'u8')},
  };
  const sample=()=>({pos:sim.data.xpos.slice(),rot:sim.data.xmat.slice(),q:sim.data.qpos.slice()});
  const contacts=()=>{
    const list=[];
    for(let i=0;i<e.ncon();i++){
      const a=e.contact_geom(i,0),b=e.contact_geom(i,1);
      if(Math.min(a,b)<2)continue;
      list.push([a,b,e.contact_dist(i)]);
    }
    return list;
  };
  return {host,prepare,setup,advance,snap,sample,contacts,
    get mask(){return mask},get sim(){return sim},get scene(){return scene},
    get step(){return step},get info(){return info},accelerated:!!e.probe};
}
