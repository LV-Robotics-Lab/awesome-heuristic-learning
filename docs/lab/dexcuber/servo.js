// Browser equivalent of handskills.five.Multi and cfop_hand.servo.Servo.
// All outputs are bounded actuator references. No forces are applied to the cube.
export function makeServo(m,model,d,p) {
  const dof=72, handAt=93, h=26, nq=27, start=model.body("l_stage");
  const handStart=model.geom_bodyid.findIndex(id=>id>=start.id);
  start.delete();
  const lookup=new Int8Array(model.ngeom).fill(-1);
  for(let i=0;i<p.geom.length;i++){
    const pad=model.geom(p.geom[i]);
    lookup[pad.id]=i;
    pad.delete();
  }
  const {K,D,L,V,kp,ki,ramp}=p;
  const stops=Array.from({length:52},(_,i)=>{
    const j=model.actuator_trnid[2*i],r=model.jnt_range;
    return model.jnt_limited[j]?[r[2*j]+.012,r[2*j+1]-.012]:null;
  });
  const ff=new m.DoubleBuffer(model.nv);
  const acc=new Float64Array(model.nv),dq=new m.DoubleBuffer(3);
  const initial=new Float64Array(4),goal=new Float64Array(4);
  const raw=new Float64Array(10),filtered=new Float64Array(10);
  const integral=new Float64Array(10),torque=new Float64Array(40);
  for(let j=0;j<52;j++)model.actuator_biasprm[10*j+2]=-D[j%h];
  const stats={peakN:0,depth:0,handDepth:0,lost:0,speed:0,saturation:0};
  // MjData.contact copies the entire vector. In MuJoCo 3.17.0 the first
  // d.ncon records in d.arena are mjContact (584 bytes, mjdata.h). Only
  // read this view after checking its layout against the public binding.
  // Recheck on memory growth. Other layouts retain the original reader.
  let real,ints,portable=false;
  function currentContacts(n) {
    if(portable||!n)return false;
    const arena=d.arena;
    if(!ArrayBuffer.isView(arena)||arena.byteOffset%8||584*n>arena.byteLength)return false;
    if(real?.buffer===arena.buffer&&real.byteOffset===arena.byteOffset)return true;
    real=new Float64Array(arena.buffer,arena.byteOffset,Math.floor(arena.byteLength/8));
    ints=new Int32Array(arena.buffer,arena.byteOffset,Math.floor(arena.byteLength/4));
    const ref=d.contact;
    for(let i=0;i<n;i++){
      const c=ref.get(i),j=146*i;
      const ok=c.dist===real[73*i]&&c.geom1===ints[j+133]&&c.geom2===ints[j+134]&&c.efc_address===ints[j+144];
      c.delete();
      if(!ok){portable=true;break}
    }
    ref.delete();
    return !portable;
  }
  function read() {
    raw.fill(0);
    let touching=false;
    const loaded=d.time>.20000001;
    const n=d.ncon,contacts=currentContacts(n)?null:d.contact,forces=d.efc_force;
    for(let i=0;i<n;i++){
      const c=contacts?.get(i),j=146*i;
      const a=c?c.geom1:ints[j+133],b=c?c.geom2:ints[j+134];
      const id=c?c.efc_address:ints[j+144],dist=c?c.dist:real[73*i];
      if(loaded&&a>=handStart&&b>=handStart)stats.handDepth=Math.max(stats.handDepth,-dist);
      if ((a>=handStart)!=(b>=handStart)){
        if(loaded)stats.depth=Math.max(stats.depth,-dist);
        if(id>=0){
          const pad=lookup[Math.max(a,b)],f=forces[id];
          if(f>.05)touching=true;
          if(pad>=0)raw[pad]+=f;
          stats.peakN=Math.max(stats.peakN,f);
        }
      }
      c?.delete();
    }
    contacts?.delete();
    if(!touching&&loaded)stats.lost++;
  }
  function drive(row,grip) {
    const pos=d.qpos,vel=d.qvel,bias=d.qfrc_bias,u=d.ctrl;
    const alpha=Math.min(1,(d.time+.001)/ramp);
    let saturating=false;
    torque.fill(0);
    for(let j=0;j<10;j++){
      filtered[j]=.8*filtered[j]+.2*raw[j];
      const ref=row[158+(j>=5)]*grip.ratio[j]*alpha;
      const e=ref>0?ref-filtered[j]:0;
      integral[j]=ref>0?Math.min(3,Math.max(-2,integral[j]+ki*e*.001)):0;
      const f=Math.min(7.5,Math.max(0,ref+kp*e+integral[j]));
      if(f!==0)for(let k=0;k<20;k++)torque[20*(j>=5)+k]+=f*grip.load[20*j+k];
    }
    acc.set(row.subarray(106,158),dof);
    m.mj_mulM(model,d,ff,acc);
    const inertial=ff.GetView();
    for(let i=0;i<2;i++){
      const base=i*nq;
      goal.set(row.subarray(base+3,base+7));
      initial.set(pos.subarray(handAt+base+3,handAt+base+7));
      m.mju_subQuat(dq,goal,initial);
      const rot=dq.GetView();
      for(let j=0;j<h;j++){
        const k=i*h+j,a=base+j+(j>=6);
        const error=j>=3&&j<6?rot[j-3]:row[a]-pos[handAt+a];
        let v=(inertial[dof+k]+bias[dof+k])+K[j]*error+D[j]*row[54+k];
        if(j>=6){
          const idx=i*20+j-6,rate=vel[dof+k],drag=D[j]*rate;
          let motor=v+torque[idx]-drag;
          // Leave room to decelerate even when pad pressure on the last
          // few millimetres of a flick moves a joint toward its end stop.
          const bounds=stops[k],angle=pos[handAt+a];
          if(bounds){
            const next=angle+.003*rate;
            if(next<bounds[0])motor=Math.max(motor,K[j]*(bounds[0]-next));
            if(next>bounds[1])motor=Math.min(motor,K[j]*(bounds[1]-next));
          }
          // Contact can accelerate a finger even at zero drive. Request a
          // braking torque near the speed limit under the same motor envelope.
          const excess=Math.abs(rate)-.98*V[j-6];
          if(excess>0){
            const sign=Math.sign(rate);
            motor=sign*Math.min(sign*motor,-D[j]*excess);
          }
          const cap=L[idx]*Math.max(0,1-Math.sign(motor)*rate/V[j-6]);
          if(Math.abs(motor)>cap+1e-10)saturating=true;
          v=drag+Math.max(-cap,Math.min(cap,motor));
          stats.speed=Math.max(stats.speed,Math.abs(rate)/V[j-6]);
        }
        u[k]=v;
      }
    }
    if(saturating)stats.saturation++;
  }
  return {read,drive,raw,stats,free(){ff.delete();dq.delete()}};
}
