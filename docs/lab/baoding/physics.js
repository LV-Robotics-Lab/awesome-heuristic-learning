import {spec} from './model.js';
import {verified} from '../upstream.js';

// A 40 and 50 mm pair uses the same model as the public viewer, with the
// size-specific arguments from FastOrbitPolicy.configuration.
export function scene(xml){
  for(const [tag,name,attrs] of spec.fields){
    const prefix=name?' name="'+name+'"':'';
    const start=xml.indexOf('<'+tag+prefix);
    if(start<0)throw Error('Missing model element '+(name||tag));
    const stop=xml.indexOf('>',start);
    let item=xml.slice(start,stop);
    for(const [attr,value] of Object.entries(attrs)){
      const replacement=attr==='meshdir'?'/assets':value;
      item=item.replace(new RegExp(' '+attr+'="[^"]*"'),' '+attr+'="'+replacement+'"');
    }
    xml=xml.slice(0,start)+item+xml.slice(stop);
  }
  return xml;
}

export async function compile(mj,xml,packed){
  await verified(packed,spec.model);
  if(packed.length!==spec.bytes)throw Error('Unexpected Dex5-S mesh set');
  const fs=new mj.MjVFS(),root='/assets/';
  mj.FS.mkdirTree(root+'dex5s_right/meshes');
  let off=0;
  try{
    // MuJoCo computes normals on import. The 3 vertex coordinates for each
    // facet are copied word for word. Do not decimate the collision surface.
    for(const [file,n,count] of spec.meshes){
      const bytes=new Uint8Array(84+50*count);
      new DataView(bytes.buffer).setUint32(80,count,true);
      const ids=new DataView(packed.buffer,packed.byteOffset+off+n*12,count*6);
      for(let k=0;k<count;k++)for(let j=0;j<3;j++){
        const src=off+ids.getUint16(6*k+2*j,true)*12;
        bytes.set(packed.subarray(src,src+12),96+50*k+12*j);
      }
      mj.FS.writeFile(root+file,bytes);
      off+=n*12+6*count;
    }
    if(off!==packed.length)throw Error('Mesh index mismatch');
    const m=mj.MjModel.from_xml_string(scene(xml),fs);
    if(!m||m.nq!==36||m.nu!==22||m.nv!==34||m.nbody!==26||m.ngeom!==73||m.neq||
       m.nmeshvert!==192693||m.nmeshface!==384734||m.opt.timestep!==.002||
       m.geom_size[71*3]!==.02||m.geom_size[72*3]!==.025)throw Error('Unexpected Baoding model');
    return m;
  }finally{
    for(const [file] of spec.meshes){try{mj.FS.unlink(root+file)}catch{}}
    fs.delete();
  }
}

// A one-bit difference in the friction coefficient changes later contacts.
// Use identical arithmetic during the planner's rollouts and on all clients.
// exp(x), x <= 0, reduced to ±ln(2)/2 before evaluating the Taylor series.
export function decay(x){
  if(x < -746)return 0;
  const k=Math.floor(x*1.4426950408889634+.5);
  const r=(x-k*.6931471803691238)-k*1.9082149292705877e-10;
  let p=1;
  for(let i=15;i>0;i--)p=1+r*p/i;
  return p*2**k;
}

export function friction(m,d){
  const f=m.dof_frictionloss,v=d.qvel;
  for(let j=0;j<22;j++){
    const ratio=v[j]/spec.speed,low=spec.dynamic[j];
    f[j]=low+(spec.static[j]-low)*decay(-ratio*ratio);
  }
}

export function apply(m,d,q){
  const ids=m.actuator_trnid,lim=m.jnt_range,u=d.ctrl;
  for(let a=0;a<22;a++){
    const j=ids[2*a];
    u[a]=Math.max(lim[2*j],Math.min(q[j],lim[2*j+1]));
  }
}
export function reset(mj,m,d,mm=0){
  mj.mj_resetData(m,d);
  d.qpos.set(spec.hold);
  // The palm faces up with its axes parallel to the world frame. The source
  // model formats the perturbed initial X position with six significant digits.
  d.qpos[22]=Number((.0208+mm*.001).toPrecision(6));
  apply(m,d,spec.hold);
  m.dof_frictionloss.set(spec.static);
  mj.mj_forward(m,d);
}
export function interpolate(a,b,t){
  const f=spec.blend[t];
  return a.map((x,j)=>x+f*(b[j]-x));
}

export function fingers(m,d){
  const v=d.xpos,q=d.qvel;
  return {centers:[v[72],v[73],v[74]-.14,v[75],v[76],v[77]-.14],
          velocity:[q[22],q[23],q[24],q[28],q[29],q[30]],joints:Array.from(d.qpos.subarray(0,22))};
}

export function contacts(d,consume){
  const list=d.contact;
  try{
    for(let i=0;i<list.size();i++){
      const point=list.get(i);
      try{consume(point)}finally{point.delete()}
    }
  }finally{list.delete()}
}

export function limits(m,d){
  let n=0;
  const q=d.qpos,r=m.jnt_range;
  for(let i=0;i<22;i++)if(q[i]<r[i*2]-.006||q[i]>r[i*2+1]+.006||!Number.isFinite(q[i]))n++;
  return n;
}

export function audit(m,d){
  const feet=[new Set(),new Set()];
  let warning=0,penetration=0,touching=false,floor='';
  const warn=d.warning;
  for(let i=0;i<warn.size();i++){
    const s=warn.get(i);
    try{warning+=s.number}finally{s.delete()}
  }
  contacts(d,c=>{
    const [g,h]=c.geom;
    penetration=Math.max(penetration,-c.dist);
    if(g<71&&h<71)return;
    if(g>=71&&h>=71){touching=true;return}
    const which=Math.max(g,h)-71,other=Math.min(g,h);
    if(!other)floor=which?'B':'A';
    else if(spec.regions[other])feet[which].add(spec.regions[other]);
  });
  const inject=d.qfrc_applied.some(x=>x!==0)||d.xfrc_applied.some(x=>x!==0);
  return {warning,penetration,inject,limits:limits(m,d),touching,floor,regions:feet.map(s=>[...s].sort())};
}

export class Judge {
  constructor(){
    this.regions=[[],[]];this.free=[0,0];this.touching=false;this.warning=0;this.violations=0;
    this.angle=0;this.previous=null;this.stack=0;this.depth=0;this.drop='';this.inject=false;
  }
  update(m,d){
    const z=audit(m,d);
    this.depth=Math.max(this.depth,z.penetration);
    this.warning=Math.max(this.warning,z.warning);
    this.violations+=z.limits;
    this.inject||=z.inject;this.regions=z.regions;this.touching=z.touching;
    if(this.drop)return;
    if(z.floor){this.drop=z.floor+' · floor';return}
    const p=d.xpos;
    for(let i=0;i<2;i++){
      const b=72+3*i,x=p[b],y=p[b+1],h=p[b+2]-.14;
      if(d.time>.15)this.free[i]=z.touching||z.regions[i].length?0:this.free[i]+.002;
      const edge=h<-.005?'below palm':Math.abs(x)>.072?(x>0?'thumb':'little finger'):
        y<-.015?'wrist':y>.155?'tips':this.free[i]>.25?'contact lost':'';
      if(edge){this.drop=(i?'B':'A')+' · '+edge;return}
    }
    const x=p[72]-p[75],y=p[73]-p[76];
    if(Math.hypot(x,y)<1.35*(.02+.025)/2){
      this.previous=null;this.stack++;return;
    }
    const next=Math.atan2(y,x);
    if(this.previous!==null){
      const step=next-this.previous;
      this.angle+=Math.atan2(Math.sin(step),Math.cos(step));
    }
    this.previous=next;
  }
  get degrees(){return this.angle*180/Math.PI}
  summary(){
    const {degrees,drop,warning,violations,stack,inject,depth}=this;
    return {degrees,drop,warning,violations,stack,inject,mm:depth*1000,
      retained:!drop,success:!drop&&!warning&&!inject&&!stack&&!violations&&depth<.002&&Math.floor(degrees/360)===2};
  }
}
