// Copyright 2026 Garena Online Private Limited. Apache-2.0. See LICENSE.txt.
// Single-environment ports of the EnvPool 1.4.0 NumPy feedback laws.
import {invoke} from '../calls.js';
const {max,min,abs}=Math;
const sat=x=>invoke('sat',()=>max(0,min(1,x))),clip=(x,n=1)=>invoke('clip',()=>max(-n,min(n,x)));
const show=a=>Array.from(a,x=>x.toFixed(4)).join(', ');
const line=(line,...values)=>({line,value:show(values)});

export function* hopper(d){
  const [,z,pitch,thigh,knee,ankle]=d.qpos;
  const [vx,vz,spin,dh,dk,da]=d.qvel.map(x=>clip(x,10));
  yield line(0,z,pitch,vx,vz);
  const height=z-1.25,shin=pitch-thigh-knee;
  const energy=vx**2+vz**2+19.6*height-9;
  yield line(1,height,shin,energy);
  const kick=sat(11.209-12*z-.7796*vz+.89219*vx);
  const land=sat(.57248-vz);
  yield line(2,kick,land);
  const lean=pitch+.024*spin,guard=lean-clip(lean,.126);
  const tip=max(0,-.153-pitch-.035*spin)*sat(8*(.15+thigh));
  yield line(3,lean,guard,tip);
  let hip=-.58105-.16978*land-kick*(.18591+.14901*shin);
  hip+=.0032828*vx-.49153*vz-.6294*height-.013177*energy;
  hip+=.81215*shin+.4729*knee-.029466*dh;
  hip-=17.004*pitch+.73278*spin+3.9978*guard;
  yield line(4,hip);
  let bend=1.0102+.35528*land+kick*(1.8728+1.7613*shin);
  bend-=.69354*vx+.37738*vz+1.0998*height+.095995*energy;
  bend-=.77354*shin+1.8775*knee+.12158*ankle;
  bend-=.057892*dh+.11219*dk+.034312*spin+11.433*guard-11.081*tip;
  yield line(5,bend);
  let toe=.35907+3.1808*land+kick*(-2.5024+.747*shin);
  toe+=7.2732*height-.63841*vx-.14923*vz-.012523*energy;
  toe+=.29981*shin-.086718*knee-.92009*ankle;
  toe+=.0057198*dk+.038557*da-.18931*spin+18.064*guard+10.06*tip;
  yield line(6,toe);
  return [clip(hip),clip(bend),clip(toe)];
}

export function* walker(d,step,{phase_sin:sin,phase_cos:cos,sat:tanh}){
  const [,z,pitch]=d.qpos;
  const v=d.qvel.map(x=>clip(x,10));
  const [vx,vz,spin]=v;
  yield line(0,z,pitch,vx,vz);
  const height=z-1.13,lean=pitch+.04*spin,slow=7-vx;
  const legs=[0,1].map(i=>{
    const [hip,knee,ankle]=d.qpos.subarray(3+i*3,6+i*3);
    const [dh,dk,da]=v.subarray(3+i*3,6+i*3);
    const thigh=hip-pitch,shin=thigh+knee;
    const reach=.45*sin(thigh)+.50*sin(shin);
    return {hip,knee,ankle,dh,dk,da,thigh,shin,reach};
  });
  yield line(1,...legs.map(v=>v.reach));
  for(const leg of legs){
    const {thigh,shin,ankle}=leg;
    const heel=z-.20*cos(pitch)-.45*cos(thigh)-.50*cos(shin);
    leg.gap=heel+.20*min(0,sin(shin+ankle))-.06;
    leg.load=sat(1-8*leg.gap);
  }
  yield line(2,...legs.map(v=>v.gap),...legs.map(v=>v.load));
  legs.forEach((leg,i)=>{
    leg.start=(1-i*2)*max(0,1-step/25);
    leg.advance=leg.hip+.0375*leg.dh;
  });
  const lead=tanh(3*(legs[0].reach-legs[1].reach));
  const swing=tanh(2*(legs[0].advance-legs[1].advance));
  yield line(3,legs[0].start,lead,swing);
  const drive=legs.map(({hip,knee,ankle,dk,load},i)=>{
    const b=legs[1-i],sign=1-i*2;
    let u=-2.989*hip-1.903*knee-.103*dk;
    u+=1.858*b.knee+.08134*b.dk-.02659*b.da;
    u-=3.375*b.reach;
    u-=.9855+1.798*pitch-.094*slow+.1444*spin;
    u+=load*(1.104+.1501*dk-1.854*lean+1.015*vz);
    u+=b.load*(1.782*lean-.2242*slow);
    u+=sign*lead*(2.946*lean-2.43*height-.1287*vz+1.06*knee+1.73*ankle);
    u+=sign*swing*(.7989+.9646*knee-1.047*ankle);
    return u;
  });
  yield line(4,...drive);
  const bend=legs.map(({hip,knee,ankle,dk,da,load,start,thigh},i)=>{
    const b=legs[1-i],sign=1-i*2;
    let u=1.277*hip-1.896*knee+1.035*ankle-.2236*dk;
    u-=.03687*da;
    u-=.7231*b.knee+.3914*b.ankle-.2525*b.dh;
    u-=4.462*pitch-.2117*slow+.2027*vz+.1621*spin;
    u-=1.74*start;
    u-=load*(.7559+1.422*thigh-.3005*ankle-13.52*height-1.124*lean-.8521*vz);
    u-=b.load*(1.025-1.399*lean);
    u+=sign*lead*(1.698*lean-13.34*height-1.216*vz-.4182*slow+.9865*knee+1.061*ankle);
    u-=sign*swing*(.6197+.3054*ankle);
    return u;
  });
  yield line(5,...bend);
  const toe=legs.map(({knee,ankle,dk,da,load,start},i)=>{
    const b=legs[1-i],sign=1-i*2;
    let u=.6828*knee+.06861*dk-.07498*da;
    u+=.1718*b.hip+1.827*b.knee-.01278*b.dk;
    u+=.09559*spin+.9042*start;
    u-=load*(.2436-1.289*ankle-6.285*height+2.014*lean-.6747*vz-.3592*slow);
    u-=.1721*slow*b.load;
    u-=sign*lead*(1.104-1.02*lean+1.793*height+.2928*vz+.6044*knee-2.788*ankle);
    u+=sign*swing*(.8552-1.055*knee-1.956*ankle);
    return u;
  });
  yield line(6,...toe);
  return [0,1].flatMap(i=>[tanh(drive[i]),tanh(bend[i]),tanh(toe[i])]);
}
