// Sam Padilla, Thinking Faster, code/src/thinking_faster/env.py (MIT).
// Between two calls to the original Python controller, advance all 50 MuJoCo
// steps here. Grips and clips can release on *any* millisecond.
export function unpack(m,base,delta){
  if(!m.ops?.length)return base;
  const raw=new Uint8Array(m.length);
  let start=0;
  for(const [k,n] of m.ops){
    const a=k<0?-1-k:k;
    raw.set((k<0?delta:base).subarray(a,a+n),start);
    start+=n;
  }
  if(start!==m.length)throw new Error('Incomplete bike model');
  return raw;
}

const norm=(x,y,z=0)=>Math.sqrt(x*x+y*y+z*z);
const dist=(a,l,r)=>norm(a[l]-a[r],a[l+1]-a[r+1],a[l+2]-a[r+2]);
const dot=(x,l,y,r)=>x[l]*y[r]+x[l+1]*y[r+3]+x[l+2]*y[r+6];
function projection(x,l,y,r,k){
  return x[l]*y[r]+x[l+k]*y[r+3]+x[l+2*k]*y[r+6];
}
export function world(mj,spec,raw,params={}){
  const S=spec.settings,C=spec.constants;
  const c={...spec.conditions,...params};
  const force=params.shove_force??0,at=params.shove_at??c.shove.at,until=at+c.shove.duration;
  const free=c.mount!=='bolted',pedal=c.mount==='free-pedal';
  const vfs=new mj.MjVFS();
  let m;
  try{
    mj.FS.writeFile('/bike.mjb',raw,{canOwn:true});
    m=mj.MjModel.mj_loadModel('/bike.mjb',vfs);
  }finally{vfs.delete();mj.FS.unlink('/bike.mjb')}
  if(!m)throw new Error('Cannot load the G1 bicycle in MuJoCo 3.16.0');
  for(const i of S._tires)m.geom_friction[3*i]=c.friction;
  if(c.backpack>0){
    const [w,h,d]=[.10,.22,.26];
    m.body_mass[S._pack]=c.backpack;
    m.body_inertia.set([h*h+d*d,w*w+d*d,w*w+h*h].map(x=>c.backpack/12*x),3*S._pack);
    m.geom_rgba[4*S._pack_geom+3]=1;
  }
  const d=new mj.MjData(m),init=spec.initial;
  for(const [k,v] of Object.entries(init))d[k].set(v.flat());
  mj.mj_forward(m,d);
  d.qacc_warmstart.set(init.qacc_warmstart);
  const tmp=new mj.DoubleBuffer(6),qr=new mj.DoubleBuffer(4),rotation=new mj.DoubleBuffer(9);
  const crank=pedal?spec.joints.crank[1]:0;
  const grips=free?Object.entries(S._grip_eq):[],clips=free?Object.entries(S._clip_eq):[];
  const posts=new Map(Object.entries(S._posts).map(([k,v])=>[Number(k),v]));
  const away=new Set(),hit=new Set();
  const readings=new Float64Array(6),moves=[];
  const trace={};
  function place(eq,here){
    if(c.regrab==='instant')return here;
    if(!here){away.add(eq);return false}
    return away.delete(eq);
  }
  function switchEq(eq,side,part,next){
    moves.push([d.time,side,part,Boolean(next)]);
    d.eq_active[eq]=next;
  }
  function reclip(eq,foot,pedal){
    // rider._relpose: locate the pedal frame in the sole frame.
    const child=foot*9,parent=pedal*9,X=d.xpos,R=d.xmat,w=m.eq_data,start=eq*11;
    const off=tmp.GetView(),rot=rotation.GetView();
    for(let i=0;i<3;i++)off[i]=X[pedal*3+i]-X[foot*3+i];
    for(let i=0;i<3;i++){
      off[i+3]=dot(off,0,R,child+i)-w[start+3+i];
      for(let j=0;j<3;j++)rot[3*i+j]=projection(R,child+i,R,parent+j,3);
    }
    mj.mju_mat2Quat(qr,rot);
    const z=qr.GetView();
    let ip=0;
    for(let i=0;i<4;i++)ip+=z[i]*w[start+6+i];
    return norm(off[3],off[4],off[5])<C.REGRAB&&2*Math.acos(Math.min(1,Math.abs(ip)))<C.RECLIP_ANGLE;
  }
  function attachments(){
    // Equality rows are contiguous for each weld/connect constraint in mj_makeConstraint.
    const count=d.nefc,type=d.efc_type,id=d.efc_id,val=d.efc_force,active=d.eq_active;
    const first=[-1,-1,-1,-1],len=[0,0,0,0];
    for(let j=0;j<count&&type[j]===0;j++){
      const e=id[j];if(!len[e]++)first[e]=j;
    }
    let slot=0;
    for(const [side,eq] of grips){
      let load=0;
      if(active[eq]){
        for(let j=0;j<len[eq];j++)load+=val[first[eq]+j]**2;
        load=Math.sqrt(load);
        if(load>C.GRIP_STRENGTH)switchEq(eq,side,'hand',0);
      }else{
        const [hand,bar]=S._grip_sites[side];
        if(place(eq,dist(d.site_xpos,3*hand,3*bar)<C.REGRAB))switchEq(eq,side,'hand',1);
      }
      readings[slot++]=load;
    }
    for(const [side,eq] of clips){
      const [foot,ped]=S._clip_bodies[side];
      let pull=0,twist=0;
      if(active[eq]){
        if(len[eq]>=6){
          const j=first[eq],r=9*foot+2,R=d.xmat;
          pull=Math.max(0,-dot(val,j,R,r));
          twist=Math.abs(dot(val,j+3,R,r))/2;
          if(pull>C.CLIP_PULL||twist>C.CLIP_TWIST)switchEq(eq,side,'foot',0);
        }
      }else if(place(eq,reclip(eq,foot,ped)))switchEq(eq,side,'foot',1);
      readings[slot++]=pull;readings[slot++]=twist;
    }
  }
  function contacts(pairs=null){
    const v=d.contact;
    try{
      for(let i=0,n=d.ncon;i<n;i++){
        const p=v.get(i),a=p.geom1,b=p.geom2;p.delete();
        if(pairs)pairs.push(a,b);
        else{
          if(posts.has(a))hit.add(posts.get(a));
          if(posts.has(b))hit.add(posts.get(b));
        }
      }
    }finally{v.delete()}
    return pairs;
  }
  function advance(ctrl,throttle){
    if(ctrl.length!==m.nu)throw new Error('Malformed G1 drive command');
    d.ctrl.set(ctrl);
    hit.clear();moves.length=0;
    let steps=0,pushed=0,torque=0,resistance=0;
    for(let i=0;i<S._steps_per_control;i++){
      const F=d.xfrc_applied,V=d.qvel,Q=d.qfrc_applied,t=d.time;
      F[6*S._torso+1]=t>=at&&t<until?-force:0;
      if(F[6*S._torso+1])pushed++;
      if(pedal){
        const ahead=C.CHAIN_RATIO*V[crank]-V[S._wheel_dof];
        const tau=Math.min(c.chain_stiffness*Math.max(0,ahead),c.chain_cap??Infinity);
        Q[S._wheel_dof]=tau;Q[crank]=-C.CHAIN_RATIO*tau;torque+=tau;
      }
      if(c.resistance){
        const speed=norm(V[0],V[1]);
        const drag=C.ROLLING*S._mass*9.81+.5*C.AIR*C.DRAG_AREA*speed**2;
        F[6*S._frame]=speed>.05?-drag*V[0]/speed:0;
        F[6*S._frame+1]=speed>.05?-drag*V[1]/speed:0;
        resistance+=speed>.05?drag:0;
      }
      mj.mj_step(m,d);steps++;
      if(c.solid_gates)contacts();
      if(free){
        attachments();
        d.ctrl[S._drive]=d.eq_active[S._grip_eq.right]?throttle/S._rear_radius:d.qvel[S._wheel_dof];
      }
    }
    d.xfrc_applied.fill(0);d.qfrc_applied.fill(0);
    return Object.assign(trace,{time:d.time,steps,ms:1000*m.opt.timestep,pushed,force,torque:torque/S._steps_per_control,drag:resistance/S._steps_per_control,
      loads:free?Array.from(readings):[],moves:moves.slice(),touching:Array.from(hit).sort()});
  }
  return {m,d,advance,contacts,trace,near:(a,b)=>mj.mj_geomDistance(m,d,a,b,.01,tmp),
    dispose(){tmp.delete();qr.delete();rotation.delete();d.delete();m.delete()}};
}