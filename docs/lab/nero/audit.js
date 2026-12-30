// Separate observer based on the upstream sim/audit.py (see LICENSE).
// It reads contacts and body poses. The controller receives neither.
import {fixtures} from './fixtures.js';

function pair(d,m,object,pads){
  const contacts=d.contact;
  let a=0,b=0;
  try{
    for(let j=0;j<d.ncon;j++){
      const c=contacts.get(j);
      try{
        const g0=c.geom1,g1=c.geom2;
        let k=pads.indexOf(g0),target=g1;
        if(k<0){k=pads.indexOf(g1);target=g0}
        if(k<0||c.efc_address<0)continue;
        if(target>=0?m.geom_bodyid[target]!==object.body:Math.max(...c.flex)!==object.flex)continue;
        const normal=Math.max(0,d.efc_force[c.efc_address]);
        if(k===0)a+=normal;else b+=normal;
      }finally{c.delete()}
    }
  }finally{contacts.delete()}
  return [a,b];
}
const {bin,inside}=fixtures;
const min=[bin[0]-inside[0],bin[1]-inside[1],.008],max=[bin[0]+inside[0],bin[1]+inside[1],bin[2]];
const round=(v,n=2)=>Number(v.toFixed(n));
function middle(d,o){
  if(o.body!==undefined)return d.xpos.slice(o.body*3,o.body*3+3);
  const centroid=new Float64Array(3);
  const points=d.flexvert_xpos;
  for(let t=o.begin*3,end=t+o.n*3;t<end;t++)centroid[t%3]+=points[t]/o.n;
  return centroid;
}
function clearance(m,d,o){
  let value=Infinity;
  function sample(a,c,r){
    value=Math.min(value,c-r-min[a],max[a]-c-r);
  }
  if(o.flex!==undefined){
    const p=d.flexvert_xpos;
    for(let t=o.begin*3;t<(o.begin+o.n)*3;t++)sample(t%3,p[t],o.radius);
    return value;
  }
  const pos=d.geom_xpos,mat=d.geom_xmat,size=m.geom_size,type=m.geom_type;
  for(const g of o.geoms){
    const i=3*g,x=size[i],y=size[i+1],z=size[i+2];
    for(let k=0;k<3;k++){
      const j=3*(i+k),u=Math.abs(mat[j]),v=Math.abs(mat[j+1]),w=Math.abs(mat[j+2]);
      const r=type[g]===6?u*x+v*y+w*z:type[g]===4?Math.hypot(u*x,v*y,w*z):
        type[g]===5?w*y+x*Math.sqrt(Math.max(0,1-w*w)):type[g]===3?y*w+x:type[g]===2?x:NaN;
      if(!Number.isFinite(r))throw Error('Unknown contact shape');
      sample(k,pos[i+k],r);
    }
  }
  return value;
}
function drift(mats,o){
  const ranges=Array.from(mats[0],(_,i)=>{
    const values=mats.map(t=>t[i]);return Math.max(...values)-Math.min(...values);
  });
  if(o.flex!==undefined){
    let peak=0;
    for(let j=0;j<ranges.length;j+=3)peak=Math.max(peak,Math.hypot(...ranges.slice(j,j+3)));
    return peak;
  }
  return Math.hypot(...ranges.slice(0,3))+o.radius*Math.hypot(...ranges.slice(3));
}

export function audit(mj,sim,program){
  const {spec,model:m}=sim;
  const {objects,pads}=spec;
  const snap=new mj.MjData(m);
  let centers,forces,near,score,until,samples,pressure;
  function reset(){
    samples=0;pressure=null;score=null;until=Infinity;
    centers=objects.map(()=>[]);near=objects.map(()=>({margin:Infinity,poses:[]}));
    forces=[];
    observe(sim.data,0);
  }
  function observe(d,t){
    const e=program.current;
    if(e?.close!==undefined&&e.release===undefined&&d.ncon){
      const [a,b]=pair(d,m,objects[e.index],pads);
      if(Math.min(a,b)>.0001)forces[t-1]=1;
      pressure=[a,b];
    }else pressure=null;
    if(t%20)return;
    snap.qpos.set(d.qpos);
    const final=t>=until-500;
    if(final)mj.mj_fwdPosition(m,snap);
    else{
      mj.mj_kinematics(m,snap);
      if(m.nflex)mj.mj_flex(m,snap);
    }
    for(const [index,o] of objects.entries()){
      const pt=middle(snap,o);
      centers[index].push(pt);
      if(!final)continue;
      const stats=near[index];
      stats.margin=Math.min(stats.margin,clearance(m,snap,o));
      stats.poses.push(o.flex!==undefined?snap.flexvert_xpos.slice(3*o.begin,3*(o.begin+o.n)):
        Float64Array.of(...pt,...snap.xmat.subarray(9*o.body,9*o.body+9)));
    }
    if(final)samples++;
  }
  function settle(){
    until=Math.ceil((sim.step+2500)/20)*20;
    return until;
  }
  function result(){
    if(until!==sim.step||samples!==26)throw Error('Incomplete dwell');
    const tally=objects.map((o,i)=>{
      const {margin,poses}=near[i],motion=drift(poses,o);
      return {name:o.name,clearance_mm:round(1000*margin,4),inside:margin>=-.0005,
        drift_mm:round(1000*motion,4),stable:motion<.004,tries:0,first:false,delivered:false};
    });
    let replans=0,total=0,both=0;
    const attempts=[];
    for(const e of program.events){
      if(e.cancel){replans++;continue}
      if(e.rule==='sweep')continue;
      const v=tally[e.index],p=centers[e.index];
      const start=Math.round(e.close*1000),end=Math.round((e.release??e.end)*1000);
      let ok=0,longest=0,gap=0;
      for(let k=start;k<end;k++){
        if(forces[k]){ok++;gap=0}else longest=Math.max(longest,++gap);
      }
      both+=ok;total+=end-start;
      const supported=!!(ok&&longest<=5&&forces[end-1]&&ok>=.99*(end-start));
      const first=Math.ceil(start/20),last=Math.floor(end/20),drop=p[last];
      const lift=Math.max(...p.slice(first,last+1).map(v=>v[2]))-p[first][2];
      const over=drop[2]>bin[2]&&Math.abs(drop[0]-bin[0])<inside[0]&&Math.abs(drop[1]-bin[1])<inside[1];
      const success=!!(e.release&&supported&&over&&lift>.075&&v.inside&&v.stable);
      if(!v.tries)v.first=success;
      if(success)v.delivered=true;
      v.tries++;
      attempts.push({name:e.name,rule:e.rule,success,closure:e.close,release:e.release,supported,
        bilateral_samples:ok,carry_samples:end-start,max_gap_ms:longest,lift_mm:round(1000*lift),
        release_xyz_mm:Array.from(drop,x=>round(1000*x)),over_opening:over});
    }
    score={total:objects.length,seconds:sim.step*.001,replans,first:tally.filter(v=>v.first).length,
      carried:tally.filter(v=>v.delivered).length,inside:tally.filter(v=>v.inside).length,closures:attempts.length,
      all_samples:total,two_pad_samples:both,objects:tally,attempts};
    return score;
  }
  sim.inspect(observe);
  reset();
  return {reset,settle,result,get pressure(){return pressure},get final(){return score},
    destroy(){sim.inspect(null);snap.delete()}};
}
