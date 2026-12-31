
// A single simulation state, plus a second MjData used only for rendering.
import init from '../vendor/mj42/init.js';

export async function go2World(signal){
  const r=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('MuJoCo '+r.status);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  let m,d,v,meta,xml,tracing=false,frames=[],steps=0,pulses=0;
  const vfs=new mj.MjVFS();

  function compile(text){
    if(m){
      if(text!==xml)throw Error('Model changed during an episode');
      return meta;
    }
    xml=text;m=mj.MjModel.from_xml_string(text,vfs);
    d=new mj.MjData(m);v=new mj.MjData(m);
    if(m.nq!==19||m.nv!==18||m.nu!==12||m.nbody!==14||m.opt.timestep!==.002)throw Error('Unexpected Go2 model');
    const names=(n,type)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj[type].value,i)||'');
    meta=JSON.stringify({nq:m.nq,nv:m.nv,nu:m.nu,dt:m.opt.timestep,friction:[...m.geom_friction],
      range:[...m.actuator_ctrlrange],geoms:names(m.ngeom,'mjOBJ_GEOM'),bodies:names(m.nbody,'mjOBJ_BODY')});
    return meta;
  }
  function pose(q){
    v.qpos.set(q);mj.mj_kinematics(m,v);
    const body=new Float32Array(7*m.nbody);
    body.set(v.xpos);body.set(v.xquat,m.nbody*3);
    return body;
  }
  function execute(start,buffer,friction){
    const view=buffer.getBuffer('f64');
    try{
      const a=view.data;
      if(a.length!==50+6*m.nbody)throw Error('Bad MuJoCo buffer');
      if(start){
        mj.mj_resetData(m,d);
        const f=friction.getBuffer('f64');
        try{m.geom_friction.set(f.data)}finally{f.release()}
        d.qpos.set(a.subarray(0,19));d.qvel.set(a.subarray(19,37));
        mj.mj_forward(m,d);
        steps=pulses=0;
      }else{
        d.ctrl.set(a.subarray(37,49));
        d.xfrc_applied.set(a.subarray(50));
        if(d.xfrc_applied[7])pulses++;
        mj.mj_step(m,d);mj.mj_step(m,d);steps+=2;
      }
      a.set(d.qpos);a.set(d.qvel,19);a[49]=d.time;
      if(tracing)frames.push(pose(d.qpos));
    }finally{view.release()}
  }
  return {compile,execute,pose,
    bodies:()=>JSON.parse(meta).bodies,
    begin(trace){tracing=trace;frames=[]},
    counts:()=>({steps,pulses}),
    nextFrame(){const frame=frames.shift();if(!frame)throw Error('Missing body state');return frame}
  };
}
