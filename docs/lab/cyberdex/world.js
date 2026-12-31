// JavaScript port of CyberOrigin's Scene and Rig, revision in pin.js.
// Geometry, joint ordering, equality constraints and materials come from the
// XML passed to MuJoCo by rig.build(). Runtime contacts use the source masks.
import {invoke} from '../calls.js';

function collisions(m,name){
  const bits=[16,32,64,128,256];
  for(let g=0;g<m.ngeom;g++){
    const key=name('GEOM',g);
    if(key==='right_palm_link_col'){m.geom_contype[g]|=4;continue}
    const match=key.match(/_finger(\d)_link(\d)_col$/);
    if(!match)continue;
    const f=Number(match[1]),k=Number(match[2]),bit=bits[f-1];
    m.geom_contype[g]|=bit;
    m.geom_conaffinity[g]=(496^bit)|(k>=(f===1?4:3)?4:0);
  }
}
const magnitude=(x,y,z)=>Math.sqrt(x*x+y*y+z*z);
function gap(d,piece,origin){
  const p=d.xpos,k=3*piece;
  return magnitude(p[k]-origin[0],p[k+1]-origin[1],p[k+2]-origin[2]);
}
export function world(mj,{config,files},move,trial){
  if(mj.mj_versionString()!=='4.2.0')throw Error('CyberDex requires MuJoCo 4.2.0');
  const spec=config.moves[move],doc=JSON.parse(spec.controller);
  const xml=spec.xml[trial]||spec.xml.rest;
  const gravity=config.tilts[trial]||[0,0,-9.81];
  const vfs=new mj.MjVFS();
  let m,d,buffer;
  function close(){buffer?.delete();d?.delete();m?.delete();buffer=d=m=null}
  try{
    for(const [name,raw]of Object.entries(files))vfs.addBuffer(name,raw);
    m=mj.MjModel.from_xml_string(xml,vfs);
    d=new mj.MjData(m);
    buffer=new mj.DoubleBuffer(6);
    const name=(kind,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+kind].value,i)||'';
    const id=(k,s)=>mj.mj_name2id(m,mj.mjtObj['mjOBJ_'+k].value,s);
    const piece=id('BODY','piece'),geom=id('GEOM','piece_geom');
    const free=m.jnt_type[m.body_jntadr[piece]]===mj.mjtJoint.mjJNT_FREE.value;
    const base=m.jnt_qposadr[id('JOINT','wrist_free')];
    const at=m.jnt_qposadr[m.body_jntadr[piece]];
    if(m.nu!==21||m.nmesh!==24||m.nmocap!==1||m.geom_bodyid[geom]!==piece||
      free!==(move!=='knob')||doc.schema!==config.schema||doc.move!==move||
      doc.amplitude!==config.amplitude||doc.bytes.length!==126)throw Error('Unexpected CyberDex release');
    const lo=[],hi=[],addr=[],cradle=[],limits=[];
    for(let i=0;i<21;i++){
      const j=m.actuator_trnid[2*i],key=name('JOINT',j);
      if(key!==doc.joints[i])throw Error('Unexpected CyberDex joint '+key);
      const a=m.jnt_range[2*j],b=m.jnt_range[2*j+1],max=Math.abs(a)>Math.abs(b)?a:b;
      const spread=/_finger[2-5]_joint2$/.test(key);
      addr.push(m.jnt_qposadr[j]);lo.push(m.actuator_ctrlrange[2*i]);hi.push(m.actuator_ctrlrange[2*i+1]);
      cradle.push(spread?0:spec.cradle*max);limits.push(m.actuator_forcerange[2*i+1]-1e-9);
    }
    mj.mj_forward(m,d);
    const opt=m.opt,dt=opt.timestep;
    opt.gravity.set(gravity);
    collisions(m,name);
    const start=d.xpos.slice(piece*3,piece*3+3);
    if(dt!==.002||m.geom_contype[id('GEOM','right_finger1_link5_col')]!==18)throw Error('Unexpected CyberDex contact setup');
    // All four moves have local Z for the marked axis, including world Z
    // at the initial orientation of the sphere, cube and knob.
    d.ctrl.set(cradle);
    for(let i=0;i<21;i++)d.qpos[addr[i]]=cradle[i];
    mj.mj_forward(m,d);
    for(let k=0;k<Math.floor(1/dt);k++)mj.mj_step(m,d);
    const prelost=gap(d,piece,start)>config.limit;
    const rest=d.qpos.slice(),restV=d.qvel.map(x=>x*0);
    const local=spec.frame==='body',steps=Math.round(config.seconds/dt);
    const state={};
    function reset(offset=[0,0,0]){
      mj.mj_resetData(m,d);
      d.qpos.set(rest);d.qvel.set(restV);
      d.mocap_pos.set(config.hand_pos);d.mocap_quat.set(spec.hand_quat);
      for(let j=0;j<3;j++){
        if(free)d.qpos[at+j]+=offset[j];
        else{d.mocap_pos[j]-=offset[j];d.qpos[base+j]-=offset[j]}
      }
      d.ctrl.set(cradle);mj.mj_forward(m,d);
      const R=d.xmat,k=9*piece;
      Object.assign(state,{n:0,lost:prelost?0:null,turn:[0,0,0],upright:[R[k+2],R[k+5],R[k+8]],
        origin:d.xpos.slice(3*piece,3*piece+3),air:0,touching:0,far:0,depth:0,deep:0,
        straight:1,saturated:0,speed:0,lean:0,contacts:0,now:0,bits:0});
    }
    function step(){mj.mj_step(m,d);state.n++}
    function angular(){
      invoke('mj_objectVelocity',()=>mj.mj_objectVelocity(m,d,mj.mjtObj.mjOBJ_BODY.value,piece,buffer,local?1:0));
      const vel=buffer.GetView();
      for(let a=0;a<3;a++)state.turn[a]+=vel[a]*dt;
      state.speed=vel[2];
    }
    function contacts(){
      let count=0,now=0,bits=0;
      const list=d.contact;
      try{
        for(let i=0;i<d.ncon;i++){
          const c=list.get(i);
          try{
            const a=c.geom1,b=c.geom2;
            if(a===geom||b===geom){
              count++;now=Math.max(now,-c.dist);
              bits|=m.geom_contype[a===geom?b:a];
            }
          }finally{c.delete()}
        }
      }finally{list.delete()}
      state.contacts=count;state.bits=bits;state.now=now;
      state.deep=Math.max(state.deep,now);state.depth+=now;
      state.air+=Number(!count);state.touching+=count;
    }
    function assess(){
      const force=d.actuator_force;
      for(let i=0;i<21;i++)if(Math.abs(force[i])>=limits[i])state.saturated++;
      state.far=Math.max(state.far,gap(d,piece,state.origin));
      const up=state.upright,R=d.xmat,k=9*piece;
      const cosine=up[0]*R[k+2]+up[1]*R[k+5]+up[2]*R[k+8];
      state.straight=Math.min(state.straight,cosine);
      state.lean=angle(cosine);
      if(state.far>config.limit||!d.qpos.every(Number.isFinite))state.lost=d.time;
    }
    return {model:m,data:d,close,reset,step,assess,contacts,angular,config,spec,doc,
      piece,dt,steps,state,lo,hi,addr,free,prelost};
  }catch(e){close();throw e}
  finally{vfs.delete()}
}
export function angle(c){return Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI}
export function result(w){
  const {turn:[x,y,z],lost,n,air,touching,far,straight,depth,deep,saturated}=w.state;
  if(w.prelost)return {turns:0,lost_at_s:0,no_contact:1,lean_deg:0,seconds:0};
  return {turns:z/(2*Math.PI),off_axis_turns:magnitude(x,y,0)/(2*Math.PI),
    seconds:n*w.dt,lost_at_s:lost,no_contact:air/n,contacts:touching/n,drift_mm:far*1000,
    lean_deg:angle(straight),depth_mm:depth/n*1000,deepest_mm:deep*1000,servo_at_limit:saturated/(21*n)};
}
export function works(w,r){
  const turns=w.spec.either?Math.abs(r.turns):r.turns;
  return r.lost_at_s===null&&turns*w.config.seconds/r.seconds>=w.config.min_turns&&
     (w.spec.lean==null||r.lean_deg<=w.spec.lean);
}
