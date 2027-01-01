import {camera} from './camera.js';

// The model always comes from scene.model in the verified Python module.
// Python keeps the original scorer. MuJoCo owns integration and warm starts.
export function world(mj, probe=null){
  if(mj.mj_versionString()!=='4.2.0')throw Error('TwinTable requires MuJoCo 4.2.0');
  let xml,m,d,render,meta,layout,draw,info,first,clock,contacts,image,masks,read,ctrl,warnings;
  let grippers;
  const high=2048,cap=256;
  const mark=(what,when)=>{if(!Object.hasOwn(first,what))first[what]=when};
  function close(){
    // d.warning is a borrowed vector. Only its per-step get(i) copies are owned.
    if(d)d.delete();if(render)render.delete();if(m)m.delete();
    m=d=render=warnings=xml=null;
  }
  function model(text){
    if(text===xml&&m)return info;
    close();
    m=mj.MjModel.from_xml_string(text);
    if(m.nu!==16||m.opt.timestep!==.0025||m.ncam!==2||m.cam_fovy[0]!==.48||
      m.cam_projection[0]!==1||m.cam_pos[2]!==1)throw Error('Unexpected TwinTable camera or model');
    d=new mj.MjData(m);render=new mj.MjData(m);
    const name=(kind,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+kind].value,i)||'');
    meta={nq:m.nq,nv:m.nv,nu:m.nu,nbody:m.nbody,ngeom:m.ngeom,nmocap:m.nmocap,
      geom:name('GEOM',m.ngeom),body:name('BODY',m.nbody),joint:name('JOINT',m.njnt),
      kind:[...m.geom_type],rgba:[...m.geom_rgba],size:[...m.geom_size]};
    for(const k of ['geom_bodyid','jnt_qposadr','body_jntadr','body_pos','qpos0'])meta[k]=[...m[k]];
    grippers=meta.geom.map(n=>/^p[01][01]$/.test(n)?+n[1]:-1);
    draw=camera(meta);
    // The seven warning counters and contact list belong to the current mjData.
    warnings=d.warning;
    const spec={qpos:m.nq,qvel:m.nv,ctrl:m.nu,xfrc_applied:m.nbody*6,mocap_pos:m.nmocap*3,
      body_pos:m.nbody*3,xpos:m.nbody*3,xmat:m.nbody*9,geom_xpos:m.ngeom*3,warning:warnings.size(),
      pairs:cap*2,addr:cap,forces:high};
    layout={};let offset=0;
    for(const [k,n] of Object.entries(spec)){layout[k]=offset;offset+=n}
    info=JSON.stringify({...meta,spec});xml=text;
    return info;
  }
  function reset(){
    mj.mj_resetData(m,d);mj.mj_resetData(m,render);
    first={};contacts=[];clock=-20;image=masks=null;read=0;ctrl=null;
  }
  function sync(op,steps,object){
    const view=object.getBuffer('f64'),a=view.data,l=layout;
    try{
      if(op==='forward'){
        m.body_pos.set(a.subarray(l.body_pos,l.body_pos+3*m.nbody));
        if(m.nmocap)d.mocap_pos.set(a.subarray(l.mocap_pos,l.mocap_pos+3*m.nmocap));
        d.qpos.set(a.subarray(l.qpos,l.qpos+m.nq));
      }
      d.ctrl.set(a.subarray(l.ctrl,l.ctrl+m.nu));
      d.xfrc_applied.set(a.subarray(l.xfrc_applied,l.xfrc_applied+m.nbody*6));
      if(op==='forward'){
        mj.mj_forward(m,d);
      }else{
        if(![4,80,120].includes(steps))throw Error('Bad integration request');
        for(let j=0;j<steps;j++)mj.mj_step(m,d);
        clock+=steps/4;
        if(steps===4){
          ctrl=d.ctrl.slice();
          if(d.xfrc_applied.some(x=>x!==0))mark('push',clock);
        }
        if(steps!==80)probe?.step(clock,d,steps);
      }
      for(const k of ['qpos','qvel','xpos','xmat','geom_xpos'])a.set(d[k],l[k]);
      for(let i=0;i<warnings.size();i++){
        const w=warnings.get(i);
        try{a[l.warning+i]=w.number}finally{w.delete()}
      }
      const n=d.ncon;
      if(n>cap||d.nefc>high)throw Error('Unexpected number of constraints');
      if(d.nefc)a.set(d.efc_force.subarray(0,d.nefc),l.forces);
      contacts=[];
      if(n){
        // d.contact views change length on every integration.
        const list=d.contact;
        try{
          for(let i=0;i<n;i++){
            const c=list.get(i);
            try{
              const u=c.geom1,v=c.geom2,addr=c.efc_address;
              a[l.pairs+2*i]=u;a[l.pairs+2*i+1]=v;a[l.addr+i]=addr;
              if(op!=='forward'&&clock>0){
                const p=meta.body[m.geom_bodyid[u]],q=meta.body[m.geom_bodyid[v]];
                if(p==='lid'||q==='lid'){
                  const other=p==='lid'?q:p;
                  if(other==='item0')mark('bud',clock);
                  if(other[0]==='p')mark(other[1]==='0'?'left':'right',clock);
                }
                if(grippers[u]>=0||grippers[v]>=0||p==='lid'||q==='lid'){
                  contacts.push([u,v,...c.pos,addr<0?0:d.efc_force[addr]]);
                }
              }
            }finally{c.delete()}
          }
        }finally{list.delete()}
      }
      return n;
    }finally{view.release()}
  }
  function cameraFrame(object){
    const view=object.getBuffer('u8');
    try{draw(d.geom_xpos,d.geom_xmat,view.data)}
    finally{view.release()}
  }
  function gainFrame(object){
    const view=object.getBuffer('u8');
    try{
      image=view.data.slice();masks=null;read++;probe?.photo(image);
    }finally{view.release()}
  }
  function maskFrame(object){
    const view=object.getBuffer('u8');
    try{
      if(view.data.length!==640*480)throw Error('Unexpected mask dimensions');
      masks=view.data.slice();probe?.masks?.(masks);
    }finally{view.release()}
  }
  function pose(){
    // Materialize the current display pose separately, never advancing the solver.
    render.qpos.set(d.qpos);render.time=d.time;
    if(m.nmocap)render.mocap_pos.set(d.mocap_pos);
    mj.mj_fwdPosition(m,render);
    const frame={tick:Math.max(0,clock),contacts,first:{...first},read,image,masks,ctrl,
      pos:Float32Array.from(render.geom_xpos),rot:Float32Array.from(render.geom_xmat),
      bodies:Float32Array.from(render.xpos),frames:Float32Array.from(render.xmat),
      forces:Float32Array.from(d.xfrc_applied),hinge:d.qpos.at(-1)};
    image=masks=null;return frame;
  }
  return {model,reset,sync,cameraFrame,gainFrame,maskFrame,pose,close,
    get meta(){return meta},get now(){return Math.max(0,clock)},get first(){return first},
    get read(){return read},get contacts(){return contacts},get data(){return d}};
}
