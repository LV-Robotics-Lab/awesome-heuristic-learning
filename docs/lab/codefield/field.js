// Numerical port of henry123-boy's world.py. The mesh builder and the
// stepper use the same functions with separate scratch arrays.
import {tinyOffset,extent,offset} from './decode.js';
const vector=n=>new Float64Array(n);
const axes=()=>[0,1,2];
export function workspace(m){
  const R=m.rank;
  return {m,u:axes().map(()=>vector(R)),d:axes().map(()=>vector(R)),
    q:vector(R),b:vector(7),g:vector(3),X:vector(14),B:vector(11),
    hidden:vector(m.net?.[0]||0),cd:vector(11),rgb:vector(3),basis:vector(8),
    v:vector(3),point:vector(3),density:0,norm:0,shift:0};
}
export function gridCoord(m,xyz,v){
  let ok=true;
  for(let i=0;i<3;i++){
    v[i]=m.tiny?xyz[i]*40+tinyOffset[i]:(xyz[i]+offset[i])/extent[i]*m.N[i];
    if(v[i]<0||v[i]>m.N[i])ok=m.tiny;
  }
  return ok;
}
export function pos(m,v,p){
  for(let j=0;j<3;j++)p[j]=m.tiny?(v[j]-tinyOffset[j])/40:v[j]/m.N[j]*extent[j]-offset[j];
  return p;
}
export function logistic(m,axis,x,t){
  const j=3*t+axis;
  return 1+Math.exp(Math.abs(Math.abs(x-(axis===0?26:0))-m.p[j])*1.8-m.s[j]*.9);
}
export function windowAxis(a,i,factor=logistic){
  for(let t=0;t<19;t++)a.u[i][t]=factor(a.m,i,a.v[i],t);
}
export function windowProducts(a){
  for(let t=0;t<19;t++){
    a.q[t]=1/(a.u[0][t]*a.u[1][t]*a.u[2][t]);
  }
}
export function threshold(a){
  let sum=0;
  for(let t=0;t<19;t++)sum+=a.q[t];
  a.density=sum-.51;
  a.mass=sum;
}
export function windowRGB(a){
  for(let j=0;j<3;j++){
    let s=0;
    for(let t=0;t<19;t++)s+=a.q[t]/a.mass*a.m.c[3*t+j];
    a.cd[j]=a.rgb[j]=s/94;
  }
}
export function interpolate(a,i){
  const m=a.m,R=m.rank,{samples,grad}=m.curves[i],u=a.u[i],d=a.d[i];
  const left=Math.max(0,Math.min(m.N[i]-1,Math.trunc(a.v[i]))),f=a.v[i]-left;
  if(m.fp32){
    for(let j=left*R,t=0;t<R;t++,j++){
      u[t]=samples[j]+Math.fround(samples[j+R]-samples[j])*f;
      d[t]=grad[j]+Math.fround(grad[j+R]-grad[j])*f;
    }
  }else{
    for(let j=left*R,t=0;t<R;t++,j++){
      u[t]=samples[j]+(samples[j+R]-samples[j])*f;
      d[t]=grad[j]+(grad[j+R]-grad[j])*f;
    }
  }
}
export function products(a){
  const x=a.u[0],y=a.u[1],z=a.u[2],q=a.q;
  for(let t=0;t<q.length;t++)q[t]=x[t]*y[t]*z[t];
}
export function contract(a){
  const H=a.m.H,q=a.q,b=a.b;
  let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
  for(let t=0,j=0;t<q.length;t++,j+=7){
    const v=q[t];
    if(v===0)continue;
    b0+=v*H[j];b1+=v*H[j+1];b2+=v*H[j+2];b3+=v*H[j+3];
    b4+=v*H[j+4];b5+=v*H[j+5];b6+=v*H[j+6];
  }
  b[0]=b0;b[1]=b1;b[2]=b2;b[3]=b3;b[4]=b4;b[5]=b5;b[6]=b6;
}
export function normalize(a){
  const b=a.b,floor=Math.max(b[0],1806);
  for(let i=1;i<7;i++)b[i]/=floor;
  b[0]/=8208;
  a.density=b[0]-.48;
}
export function gradient(a){
  const x=a.u[0],y=a.u[1],z=a.u[2],dx=a.d[0],dy=a.d[1],dz=a.d[2],H=a.m.H;
  let gx=0,gy=0,gz=0;
  for(let t=0;t<x.length;t++){
    const h=H[t*7];
    if(h===0)continue;
    gx+=dx[t]*z[t]*y[t]*h;
    gy+=dy[t]*x[t]*z[t]*h;
    gz+=dz[t]*y[t]*x[t]*h;
  }
  a.g[0]=gx;a.g[1]=gy;a.g[2]=gz;
  let r=0;
  for(let j=0;j<3;j++){a.g[j]/=8208;r+=a.g[j]**2}
  a.norm=Math.sqrt(r);
}
export function features(a){
  const X=a.X,b=a.b,B=a.B;
  for(let j=0;j<6;j++)X[j]=b[j+1];
  for(let j=0;j<3;j++){
    X[j+6]=a.g[j]/(a.norm+1e-8);
    X[j+10]=a.point[j];
    B[j]=b[j+1]+.5;
    B[j+3]=-b[j+4];
  }
  X[9]=Math.log1p(a.norm);X[13]=1;
}
export function activate(a){
  const m=a.m,w=m.w,n=m.net[0],div=m.net[1],h=a.hidden;
  h.fill(0);
  for(let i=0,k=14;i<14;i++){
    const input=a.X[i]*w[i];
    for(let j=0;j<n;j++,k++)h[j]+=input*w[k];
  }
  for(let j=0;j<n;j++){
    const t=h[j]/div;
    h[j]=m.k===30?.73*Math.tanh(t)+.27*Math.sin(t):Math.tanh(t);
  }
}
export function coefficients(a){
  const m=a.m,w=m.w,h=a.hidden,cd=a.cd;
  cd.fill(0);
  for(let i=0,k=14*(1+h.length);i<h.length;i++){
    const z=h[i];
    for(let j=0;j<11;j++,k++)cd[j]+=z*w[k];
  }
  for(let j=0;j<11;j++)cd[j]=a.B[j]+cd[j]*w[w.length-11+j]/m.net[2];
}
// P receives a direction pointing from the camera into the scene. The
// original color() reverses it once, producing the camera-facing basis.
export function basis(a,d){
  const x=-d[0],y=-d[1],z=-d[2],v=a.basis;
  v[0]=x;v[1]=y;v[2]=z;v[3]=2*x*y;v[4]=2*y*z;v[5]=2*x*z;v[6]=x*x-y*y;v[7]=z*z-.33;
}
export function light(a){
  let s=0;
  for(let i=0;i<8;i++)s+=a.cd[3+i]*a.basis[i];
  for(let j=0;j<3;j++)a.rgb[j]=Math.max(0,Math.min(1,a.cd[j]+s));
  a.shift=s;
}
export function values(a){
  pos(a.m,a.v,a.point);
  if(a.m.tiny){
    for(let j=0;j<3;j++)windowAxis(a,j);
    windowProducts(a);threshold(a);windowRGB(a);return;
  }
  for(let j=0;j<3;j++)interpolate(a,j);
  products(a);contract(a);normalize(a);gradient(a);
  features(a);activate(a);coefficients(a);
}
export function query(a,x,y,z,azimuth,polar){
  if(!gridCoord(a.m,[x,y,z],a.v))return [-1,0,0,0];
  values(a);
  if(!a.m.tiny){
    const t=Math.sin(polar);
    basis(a,[t*Math.cos(azimuth),t*Math.sin(azimuth),Math.cos(polar)]);
    light(a);
  }
  return [a.density,...a.rgb];
}
