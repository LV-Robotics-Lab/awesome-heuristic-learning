// Passive instrumentation of the original impact layout. The port exposed
// to Python has no reference to this observer, its inputs, or its output.
export function impactMonitor(mj,m,spec){
  const box=new mj.DoubleBuffer(6),launch=spec.flights[0];
  const a=launch.body,b=spec.objects.find(o=>o.name==='Eraser').body;
  const i=m.jnt_qposadr[m.body_jntadr[b]];
  let x0,y0,s;
  function reset(){
    s={applied:0,first:null,last:null,touch:0,peak_N:0,shift_mm:0,at:0,valid:true};
  }
  function sample(d,t){
    if(t<launch.start)return;
    const pos=d.qpos;
    s.at=t;
    if(t===launch.start){x0=pos[i];y0=pos[i+1];return}
    s.shift_mm=1000*Math.hypot(pos[i]-x0,pos[i+1]-y0);
    // mj_step integrated [t-1,t) with this actual wrench.
    const on=t<=launch.start+launch.ticks,force=d.xfrc_applied;
    const ok=launch.force.every((f,k)=>force[6*a+k]===(on?f:0));
    if(!ok)s.valid=false;
    if(on&&ok)s.applied++;
    let total=0;
    const contacts=d.contact;
    try{
      for(let j=0;j<d.ncon;j++){
        const c=contacts.get(j);
        try{
          const u=m.geom_bodyid[c.geom1],v=m.geom_bodyid[c.geom2];
          if(!(u===a&&v===b||u===b&&v===a))continue;
          mj.mj_contactForce(m,d,j,box);
          total+=Math.max(0,box.GetView()[0]);
        }finally{c.delete()}
      }
    }finally{contacts.delete()}
    if(total>0){
      s.first??=t;s.last=t;s.touch++;
      s.peak_N=Math.max(s.peak_N,total);
    }
  }
  return {sample,reset,get stats(){return s},destroy(){box.delete()}};
}
