// Solve the small regression problems here by Gaussian elimination with pivoting.
export function fit(A,b,ridge=0) {
  const n=A[0].length;
  const a=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>
    A.reduce((s,row,k)=>s+row[i]*(j===n?b[k]:row[j]),i===j?ridge:0)));
  for(let k=0;k<n;k++){
    let best=k;
    for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[best][k]))best=i;
    [a[k],a[best]]=[a[best],a[k]];
    const d=a[k][k];
    if(Math.abs(d)<1e-12)throw new Error('Singular feature matrix');
    for(let j=k;j<=n;j++)a[k][j]/=d;
    for(let i=0;i<n;i++){
      if(i===k)continue;
      const c=a[i][k];
      for(let j=k;j<=n;j++)a[i][j]-=c*a[k][j];
    }
  }
  return a.map(row=>row[n]);
}
export const rhs=([x,y,z])=>[10*(y-x),x*(28-z)-y,x*y-8*z/3];
const lift=([x,y,z])=>[1,x,y,z,x*x,x*y,x*z,y*y,y*z,z*z];
export const predict=(weights,x)=>{
  const phi=lift(x);
  return weights.map(row=>row.reduce((s,a,i)=>s+a*phi[i],0));
};
export function rk4(f,y,dt=.002){
  const add=(a,w)=>y.map((v,i)=>v+w*dt*a[i]);
  const a=f(y), b=f(add(a,.5)), c=f(add(b,.5)), d=f(add(c,1));
  return add(a.map((x,i)=>x+2*b[i]+2*c[i]+d[i]),1/6);
}
export function identify(){
  const X=[[-8,8,27]];
  for(let i=1;i<5000;i++)X.push(rk4(rhs,X.at(-1)));
  const A=X.slice(1,-1).map(lift);
  return [0,1,2].map(axis=>{
    const b=A.map((_,k)=>(X[k+2][axis]-X[k][axis])/.004);
    let support=A[0].map((_,i)=>i);
    const solve=alpha=>fit(A.map(row=>support.map(j=>row[j])),b,alpha);
    for(let i=0;i<10;i++){
      const w=solve(.05),keep=support.filter((_,j)=>Math.abs(w[j])>=.1);
      if(keep.length===support.length)break;
      support=keep;
    }
    const w=solve(0);
    return A[0].map((_,i)=>support.includes(i)?w[support.indexOf(i)]:0);
  });
}
export function fitCosine(){
  const rows=[],target=[];
  for(let i=0;i<128;i++){
    const t=i*.17,x=1.4*Math.sin(.7*t),c=Math.cos(t);
    rows.push([x*x,c,1]);
    target.push(x*x+2.5382*c-.5);
  }
  return fit(rows,target);
}
