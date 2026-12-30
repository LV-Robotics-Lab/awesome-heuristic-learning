// Symmetric diagonal pivoting for the controller's damped normal equations.
// Like the 8×8 mass matrix these 16×16 systems are positive definite.
import {invoke} from "../calls.js";
export function solve(A,b) {
  const n=b.length,order=Array.from(b,(_,i)=>i);
  // Diagonal pivoting on the input, then a left-looking LDLᵀ. Later
  // pivots only see original diagonals until their columns are factored.
  for(let j=0;j<n;j++){
    let best=j;
    for(let i=j+1;i<n;i++)if(A[order[i]*(n+1)]>A[order[best]*(n+1)])best=i;
    [order[j],order[best]]=[order[best],order[j]];
  }
  const L=new Float64Array(n*n),d=new Float64Array(n),tmp=new Float64Array(n);
  for(let j=0;j<n;j++){
    for(let k=0;k<j;k++)tmp[k]=d[k]*L[j*n+k];
    for(let i=j;i<n;i++){
      let s=0;
      for(let k=0;k<j;k++)s+=L[i*n+k]*tmp[k];
      const a=A[order[i]*n+order[j]]-s;
      if(i===j){
        if(!(a>0))throw Error('Singular motion system');
        d[j]=a;
      }else L[i*n+j]=a/d[j];
    }
  }
  const x=new Float64Array(n),result=new Float64Array(n);
  for(let i=0;i<n;i++){
    x[i]=b[order[i]];
    for(let j=0;j<i;j++)x[i]-=L[i*n+j]*x[j];
  }
  for(let i=n-1;i>=0;i--){
    x[i]/=d[i];
    for(let j=i+1;j<n;j++)x[i]-=L[j*n+i]*x[j];
    result[order[i]]=x[i];
  }
  return result;
}
export const squared=u=>u.reduce((s,v)=>s+v*v,0);

// 17 calls for a finite-difference Jacobian, then one 16-coordinate step.
export function update(objective,x,damping) {
  const r=objective(x);
  const columns=Array.from(x,(v,j)=>{
    const u=x.slice();
    u[j]=v+.0001;
    return objective(u).map((z,i)=>(z-r[i])*10000);
  });
  const inner=(u,v)=>u.reduce((s,w,i)=>s+w*v[i],0);
  const hessian=columns.flatMap((u,i)=>columns.map((v,j)=>inner(u,v)+(i===j?damping:0)));
  const direction=invoke('LDLT',()=>solve(hessian,columns.map(c=>inner(c,r))));
  return {before:Math.sqrt(squared(r)),proposed:x.map((v,j)=>v-.8*direction[j])};
}
