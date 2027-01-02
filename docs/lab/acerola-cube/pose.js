import {clip} from './control.js';
const a=Math.SQRT1_2;
const frame=[a,0,a,0,1,0,-a,0,a],mirror=[-a,0,-a,0,1,0,-a,0,a];
const wrist=[-.29,.045,0],rightSigns=[-1,1,1,-1,-1,1];
const dots=(M,v)=>[0,3,6].map(i=>M[i]*v[0]+M[i+1]*v[1]+M[i+2]*v[2]);
const T=M=>M.map((_,i)=>M[3*(i%3)+Math.floor(i/3)]);
const mul=(M,N)=>T(T(N).flatMap((_,i,cols)=>i%3?[]:dots(M,cols.slice(i,i+3))));
const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const sub=(x,y)=>x.map((n,i)=>n-y[i]);
function orthogonal(M){
  // Newton iteration for the proper polar factor (right reflection already undone).
  for(let k=0;k<8;k++){
    const x=M.slice(0,3),y=M.slice(3,6),z=M.slice(6);
    const c=[...cross(y,z),...cross(z,x),...cross(x,y)],d=x[0]*c[0]+x[1]*c[1]+x[2]*c[2];
    if(!(d>0))throw Error('Invalid wrist basis');
    const next=M.map((v,i)=>(v+c[i]/d)*.5);
    if(Math.max(...sub(next,M).map(Math.abs))<2e-15)return next;
    M=next;
  }
  return M;
}
function matrix(w,x,y,z){
  return [w*w+x*x-y*y-z*z,2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),w*w+y*y-x*x-z*z,2*(y*z-w*x),
    2*(x*z-w*y),2*(y*z+w*x),w*w+z*z-x*x-y*y];
}
export function observe(q){
  const r=mul(T(frame),matrix(q[3],q[4],q[5],q[6])),p=dots(T(frame),q);
  return [0,1,2].flatMap(i=>[...r.slice(3*i,3*i+3),p[i]/.057]).concat([0,0,0,1]);
}
function move(hand,i,last){
  const M=hand.matrix,t=i?frame:mirror;
  let r=orthogonal(mul(t,[0,1,2,4,5,6,8,9,10].map(k=>M[k]))),p=dots(t,[M[3],M[7],M[11]]).map(x=>x*.057);
  if(last.r){
    const delta=mul(r,T(last.r)),axis=[delta[7]-delta[5],delta[2]-delta[6],delta[3]-delta[1]];
    const norm=Math.hypot(...axis),angle=Math.atan2(norm,delta[0]+delta[4]+delta[8]-1);
    const gap=sub(dots(r,wrist),dots(last.r,wrist)),dp=sub(p,last.p);
    const step=Math.min(1,.048/Math.max(1e-9,angle),.01/Math.max(1e-9,Math.hypot(...dp.map((u,j)=>u+gap[j]))));
    const half=angle*step/2;
    r=angle<1e-9?last.r:mul(matrix(Math.cos(half),...axis.map(x=>x*Math.sin(half)/norm)),last.r);
    p=last.p.map((x,j)=>x+dp[j]*step);
  }
  const pi=Math.PI;
  const e=[Math.atan2(-r[6],r[0]),Math.asin(clip(r[3],-1,1)),Math.atan2(-r[5],r[4])].map((x,k)=>{
    if(!last.euler)return x;
    const d=x-last.euler[k]+pi;
    return last.euler[k]+(d-2*pi*Math.floor(d/(2*pi)))-pi;
  });
  Object.assign(last,{p,r,euler:e});
  const q=p.concat(e).map((x,j)=>i?x:x*rightSigns[j]);
  return q.concat(hand.fingers.map((x,k)=>{
    const j=k%4;
    return k<4?clip(x,[-.349,-1.222,0,0][j],[1.222,.524,1.047,1.396][j]):
      clip(x,[-.262,-.436,0,0][j],[1.396,.436,1.571,.873][j]);
  }));
}
export function command(hands,last,old){
  const out=hands.map((hand,i)=>move(hand,i,last[i]));
  if(old)out.forEach((q,i)=>{
    for(let j=0;j<6;j++){
      const lim=j<3?.01:.048;
      q[j]=clip(q[j],old[i][j]-lim,old[i][j]+lim);
    }
  });
  return out;
}
