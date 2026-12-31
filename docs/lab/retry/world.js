// Run the author’s XML on the MuJoCo 4.2 stepper. Read pose sensors from a
// second MjData, so evaluating the bin never mutates the running trajectory.
import init from '../vendor/mj42/init.js';

export async function physics(signal,xml){
  const res=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!res.ok)throw Error('MuJoCo '+res.status);
  const wasmBinary=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('This workcell requires MuJoCo 4.2.0');
  const vfs=new mj.MjVFS(),m=mj.MjModel.from_xml_string(xml,vfs);
  const d=new mj.MjData(m),aux=new mj.MjData(m);
  const names=Array.from({length:m.ngeom},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i)||'');
  const block=names.indexOf('block');
  const site=Array.from({length:m.nsite},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_SITE.value,i)).indexOf('interior');
  if(m.nq!==12||m.nu!==5||m.opt.timestep!==.002||block<0||site<0)throw Error('Invalid workcell');
  const arr=(a,i,k)=>[...a.subarray(i*k,i*k+k)];
  const geoms=names.map((name,i)=>({name,half:arr(m.geom_size,i,3),color:arr(m.geom_rgba,i,4)}));
  let tick=0,tape=null,began=0;
  function forward(){
    aux.time=d.time;
    aux.qpos.set(d.qpos);aux.qvel.set(d.qvel);aux.ctrl.set(d.ctrl);
    mj.mj_forward(m,aux);
  }
  function read(a,i){
    forward();
    a.set(aux.geom_xpos.subarray(block*3,block*3+3),i);
    a.set(aux.geom_xmat.subarray(block*9,block*9+9),i+3);
  }
  function reset(mm){
    mj.mj_resetData(m,d);mj.mj_resetData(m,aux);
    tick=0;tape=null;began=0;
    d.ctrl.set([0,-.12,.14,.020,.020]);
    d.qpos.set([-.12,0,.14,.020,.020,mm/1000]);
    for(let i=0;i<250;i++)mj.mj_step(m,d);
    const q=d.qpos;
    if(!d.qvel.every(n=>Math.abs(n)<=1e-5)||Math.abs(q[5]-mm/1000)>.0001||
      Math.abs(q[6]+.12)>.0001||Math.abs(q[7]-.015)>.0001)throw Error('Settling failed');
    const row=new Float64Array(12);read(row,0);
    return row;
  }
  function commands(a){
    const b=a.getBuffer('f64');
    try{
      if(b.data.length!==4000||!b.data.every(Number.isFinite))throw Error('Invalid pick commands');
      tape=b.data.slice();
    }finally{b.release()}
    began=tick;
  }
  function step(n){
    if(tick+n>12000)throw Error('Exceeded the 24 s deadline');
    const rows=new Float64Array(12*n);
    for(let i=0;i<n;i++){
      const k=tick-began;
      if(tape&&k>=4000)tape=null;
      if(tape&&k%5===0)d.ctrl.set(tape.subarray(k,k+5));
      mj.mj_step(m,d);
      tick++;
      if(Math.abs(d.time-(.5+tick*.002))>1e-8||!d.qpos.every(Number.isFinite))throw Error('Bad clock or state at '+tick);
      read(rows,i*12);
    }
    return rows;
  }
  function pose(){
    return {x:aux.geom_xpos.slice(),R:aux.geom_xmat.slice(),ctrl:d.ctrl.slice(),q:d.qpos.slice(),tick};
  }
  forward();
  const goal={p:arr(aux.site_xpos,site,3),R:arr(aux.site_xmat,site,9),half:arr(m.site_size,site,3)};
  return {arena:{reset,commands,step},geometry:{geoms,goal,block},pose};
}
