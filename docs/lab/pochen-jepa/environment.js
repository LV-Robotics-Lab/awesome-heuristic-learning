// Rebuild each model from its untouched task template and the chosen
// publication row. No past states, images or actions are read here.
import {verified} from '../upstream.js';
import {physics,fixed,exact} from '../jepa2265/simulation.js';
import {camera} from '../jepa2265/optics.js';
import {Scene} from '../jepa2265/scene.js';
import {uniform,perception} from './random.js';
import {tasks,groups,manifest} from './starts.js';
import {sums} from './probes.js';

const url=name=>new URL(name,import.meta.url);
async function moduleFor(name,signal){
  const r=await fetch(url(name),{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return WebAssembly.compile(await verified(await r.arrayBuffer(),sums[name]));
}
export async function program(signal){
  const [policy,sensor,source]=await Promise.all([moduleFor('controller.wasm',signal),
    moduleFor('noise.wasm',signal),fixed(url('lib.rs.txt'),sums['lib.rs.txt'],signal)]);
  return {policy,sensor,source};
}

async function records(task,signal){
  const files=JSON.parse(await fixed(url('files.json'),manifest,signal));
  const {name,sha,size}=files[task].starts;
  const r=await fetch(url(name),{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  const data=await exact(r.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}

export async function bench(mj,task,code,signal=new AbortController().signal){
  if(!tasks.includes(task))throw Error('Unknown task');
  const [sim,starts]=await Promise.all([physics(mj,import.meta.url,task,manifest,signal),records(task,signal)]);
  const {model:m,meta,data:d}=sim;
  if(m.opt.timestep!==.002||m.nu!==14||m.ncam!==3)throw Error('Unexpected PiPER model');
  const original=Object.fromEntries(['body_mass','body_inertia','geom_friction','cam_pos'].map(k=>[k,m[k].slice()]));
  let eye;
  function setup(layout){
    if(!Object.hasOwn(starts,layout))throw Error('Layout and task do not match');
    const [split,index]=layout.split('-');
    if(task!==tasks[groups[split][index]])throw Error('Invalid start membership');
    const [seed,props,fixture,skip,pcg,extra]=starts[layout];
    const wide=split==='perturbed',eps=wide?.14:.10,cam=wide?.00035:.00025;
    const random=uniform(BigInt(seed)^0x5a17n,skip);
    if(meta.fixture!==null){
      m.body_pos.set(fixture.slice(0,2),3*meta.fixture);
      m.body_quat.set(fixture.slice(2),4*meta.fixture);
    }
    for(const [key,before] of Object.entries(original))m[key].set(before);
    const mass=m.body_mass,inertia=m.body_inertia,friction=m.geom_friction,xy=m.cam_pos;
    for(const id of meta.density){
      const rho=random(1-eps,1+eps);
      mass[id]*=rho;
      for(let j=0;j<3;j++)inertia[3*id+j]*=rho;
    }
    for(let i=0;i<m.ngeom;i++)friction[i*3]*=random(1-eps,1+eps);
    for(let i=0;i<m.ncam;i++)for(let j=0;j<2;j++)xy[i*3+j]+=random(-cam,cam);
    mj.mj_setConst(m,d);
    meta.qpos.splice(16,props.length,...props);
    meta.seed=seed;
    meta.poses=Object.fromEntries(meta.objects.map(k=>[k,null]));
    if(task==='cube_turn')meta.poses.cube=extra;
    if(task==='airpods_insertion')meta.mate_side=extra;
    if(task==='jepa_perturbation'){
      const [block,offset,x,dx,dy]=extra;
      meta.poses[block]=[x];
      meta.shift={block,new_offset:[dx,dy]};
      meta.from_x=offset;
    }
    meta.trigger=random(105,185);
    const cameraRng=perception(code.sensor,seed,pcg,wide);
    const scene=new Scene(sim,{random,reset:()=>cameraRng.reset()});
    scene.reset();
    sim.refresh();
    return {scene,random,cameraRng};
  }
  return {sim,setup,code,
    get eye(){return eye??=camera(sim)},
    dispose(){eye?.dispose();sim.dispose()}};
}
