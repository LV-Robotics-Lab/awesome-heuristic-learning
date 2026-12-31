// Dense row-major matrices. The controller and the offline motion preparation
// both solve small damped least-squares systems with positive-definite normals.
export const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
export const limit=(x,b)=>clamp(x,-b,b);
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const yaw=r=>Math.atan2(r[3],r[0]);
export const rotate=(m,[x,y,z])=>[
  m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z
];
export function times(a,b){
  const out=new Array(9);
  for(let i=0;i<9;i+=3)for(let j=0;j<3;j++)
    out[i+j]=a[i]*b[j]+a[i+1]*b[j+3]+a[i+2]*b[j+6];
  return out;
}
export function axis(id,a){
  const c=Math.cos(a),s=Math.sin(a);
  if(id===0)return [1,0,0,0,c,-s,0,s,c];
  if(id===1)return [c,0,s,0,1,0,-s,0,c];
  return [c,-s,0,s,c,0,0,0,1];
}
export function unit(q){
  const n=Math.sqrt(q[0]**2+q[1]**2+q[2]**2+q[3]**2);
  return [q[0]/n,q[1]/n,q[2]/n,q[3]/n];
}
export function matrix(q){
  const [w,x,y,z]=unit(q);
  return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
    2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
    2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
}
export function solve(J,y,lambda){
  const n=y.length,rows=new Float64Array(n*n),b=new Float64Array(n);
  // Lower triangle of L such that L Lᵀ = Jᵀ J + λI.
  for(let i=0;i<n;i++){
    for(let j=0;j<=i;j++){
      let x=0;
      for(let r=0;r<n*n;r+=n)x+=J[r+i]*J[r+j];
      if(i===j)x+=lambda;
      for(let k=0;k<j;k++)x-=rows[i*n+k]*rows[j*n+k];
      rows[i*n+j]=i===j?Math.sqrt(x):x/rows[j*n+j];
    }
    let sum=0;
    for(let k=0;k<n;k++)sum+=J[k*n+i]*y[k];
    for(let k=0;k<i;k++)sum-=rows[i*n+k]*b[k];
    b[i]=sum/rows[i*n+i];
  }
  for(let i=n-1;i>=0;i--){
    for(let k=i+1;k<n;k++)b[i]-=rows[k*n+i]*b[k];
    b[i]/=rows[i*n+i];
  }
  return b;
}

// Choose the largest quaternion component for a stable inverse near π.
export function quaternion(r){
  const diag=[1+r[0]+r[4]+r[8],1+r[0]-r[4]-r[8],1-r[0]+r[4]-r[8],1-r[0]-r[4]+r[8]];
  const k=diag.indexOf(Math.max(...diag));
  const s=Math.sqrt(diag[k]),q=s*s;
  const v=[r[7]-r[5],r[2]-r[6],r[3]-r[1]],xy=r[1]+r[3],xz=r[2]+r[6],yz=r[5]+r[7];
  return (k===0?[q,...v]:k===1?[v[0],q,xy,xz]:k===2?[v[1],xy,q,yz]:[v[2],xz,yz,q]).map(x=>x/(2*s));
}
export function blend(a,b,w){
  const p=quaternion(a),q=quaternion(b);
  const d=p.reduce((v,x,i)=>v+x*q[i],0);
  const angle=Math.acos(Math.min(1,Math.abs(d)));
  const scale=t=>angle<1e-8?t:Math.sin(angle*t)/Math.sin(angle);
  const x=scale(1-w),y=scale(w)*(d<0?-1:1);
  return matrix(p.map((v,i)=>x*v+y*q[i]));
}
