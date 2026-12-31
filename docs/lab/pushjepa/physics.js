import {world} from '../vendor/mj315/index.js';
import {point,wrist} from './depth.js';

function use(v,fn,dtype='f64'){
  const b=v.getBuffer(dtype);
  try{return fn(b.data)}finally{b.release()}
}
export function physics(e,spec,variants){
  e.arm64_dot?.();
  let sim,render,last,seq=0,tip=false,first=null;
  const describe=()=>{
    const {model:m}=sim;
    const model={ngeom:m.ngeom,nbody:m.nbody,goals:spec.goals,loops:spec.loops,tip:spec.tip,
      table:spec.table,letterIds:spec.letterIds,accelerated:sim.accelerated};
    for(const [name,val] of Object.entries(m)){
      if(name.startsWith('mesh_')||name.startsWith('geom_'))model[name]=val.slice();
    }
    return model;
  };
  function derive(){
    const {data,renderState}=sim;
    renderState.time=data.time;
    renderState.qpos.set(data.qpos);
    sim.mj_fwdPosition();
    return renderState;
  }
  function pose(){
    const d=derive();
    return {xyz:d.geom_xpos.slice(),mat:d.geom_xmat.slice(),q:sim.data.qpos.slice(0,6),
      tip,cmd:sim.data.ctrl.slice(),time:sim.data.time};
  }
  function pull(a){
    const {data:d}=sim;
    a.set(d.qpos,6);
    a.set(d.qvel,40);
    a.set(point(d.xmat,d.xpos,spec.site.body,spec.site.p),70);
    const n=e.ncon();
    if(n*3+76>a.length)throw Error('Contact capacity exceeded');
    a[73]=e.time();a[74]=e.warning();a[75]=n;
    tip=false;
    for(let j=0;j<n;j++){
      const u=e.contact_geom(j,0),v=e.contact_geom(j,1);
      a[76+2*j]=u;
      a[77+2*j]=v;
      a[76+2*n+j]=e.contact_dist(j);
      if(u===spec.tip||v===spec.tip)tip=true;
    }
  }
  const api={
    open(key){
      const bytes=variants.get(String(key));
      if(!bytes)throw Error('No verified model for '+key);
      sim?.model.delete();
      sim=world(e,bytes);
      render=wrist(sim.model,spec);
      seq=0;last=first=null;
      return JSON.stringify({tip:spec.tip,table:spec.table});
    },
    forward(v){
      use(v,a=>{
        const {data:d}=sim;
        d.ctrl.set(a.subarray(0,6));
        d.qpos.set(a.subarray(6,40));
        d.qvel.set(a.subarray(40,70));
        sim.mj_forward();
        pull(a);
      });
    },
    step(v){
      use(v,a=>{
        sim.data.ctrl.set(a.subarray(0,6));
        sim.mj_step();
        pull(a);
      });
    },
    depth(v){
      use(v,z=>render(sim.data,derive(),z),'f32');
    },
    input(v,mask){
      // Save the image actually handed to estimate(), including sensor noise
      // and any correction. The viewer never draws into the observation.
      use(v,z=>{
        if(!seq)first=z.slice();
        const sample=new Uint8Array(z.length);
        for(let i=0;i<sample.length;i++){
          const mm=Math.fround(z[i]*1000);
          sample[i]=mm<1||mm>650?0:Math.min(254,Math.max(1,Math.round((575-mm)*4)));

        }
        use(mask,m=>{for(let i=0;i<m.length;i++)if(m[i])sample[i]=255},'u8');
        last={seq:++seq,pixels:sample};
      },'f32');
    }
  };
  return {api,describe,pose,frame:()=>last,initial:()=>first};
}
