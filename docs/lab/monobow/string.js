// Open-string port of Fan Zhou's MonoBow (MIT). See LICENSE.txt and NOTICE.md.
import {config} from './config.js';

function reflect(ring,i,delay,loss){
  const n=Math.floor(delay),k=i-n,a=delay-n;
  const x=ring[k&255],y=ring[(k-1)&255];
  const v0=.64*x+.18*(ring[(k+1)&255]+y);
  const v1=.64*y+.18*(x+ring[(k-2)&255]);
  return -loss*((1-a)*v0+a*v1);
}

export function string(rig){
  const left=new Float64Array(256),right=new Float64Array(256);
  const load=new Float64Array(2500*96),wave=Math.sqrt(rig.tension/.00066),z2=2*.00066*wave;
  let n0=0,v0=0;
  function junction(k,n,v,dist,counts){
    counts.junction++;
    const l=2*dist*96000/wave,r=2*(.330-dist)*96000/wave;
    let sum=0,slips=0;
    for(let j=0;j<96;j++){
      const t=(j+1)/96,i=k*96+j,normal=n0+(n-n0)*t,bow=v0+(v-v0)*t;
      const a=reflect(left,i,l,.991),b=reflect(right,i,r,.996);
      counts.reflect+=2;
      const dv=bow-a-b,limit=rig.mu*normal;
      let force=z2*dv;
      if(Math.abs(force)>limit){
        const excess=Math.abs(dv)-limit/z2;
        force=Math.sign(dv)*limit*(.24+.22/(1+excess/.06));
        slips++;
      }
      const u=a+b+force/z2;
      left[i&255]=u-a;right[i&255]=u-b;
      load[i]=-a*z2;
      sum+=force;
    }
    n0=n;v0=v;
    return {ft:sum/96,slips};
  }
  return {junction,load};
}

// Direct form II transposed, with zero initial conditions.
function filter(x,out,b0,b1,b2,a1,a2,weight){
  let z0=0,z1=0;
  for(let i=0;i<x.length;i++){
    const v=x[i],y=v*b0+z0;
    z0=v*b1-y*a1+z1;z1=v*b2-y*a2;
    if(weight==null)out[i]=y;else out[i]+=weight*y;
  }
}
export function radiate(load,counts){
  counts.radiate++;
  const y=load.map(v=>.23*v);
  for(const [freq,q,weight] of config.modes){
    const w=2*Math.PI*freq/96000,a=Math.sin(w)/(2*q),k=a/(1+a);
    filter(load,y,k,0,-k,-2*Math.cos(w)/(1+a),(1-a)/(1+a),weight);
    counts.filter++;
  }
  for(const [b0,b1,b2,,a1,a2] of config.filter){
    filter(y,y,b0,b1,b2,a1,a2);counts.filter++;
  }
  const sound=new Float64Array(y.length/4);
  for(let i=0;i<sound.length;i++){
    const centre=i*4;
    let total=0;
    for(let j=Math.max(-40,-centre);j<=Math.min(40,y.length-1-centre);j++){
      total+=y[centre+j]*config.fir[40-j];
    }
    sound[i]=.86*total;
  }
  return sound;
}
