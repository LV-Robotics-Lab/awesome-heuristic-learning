// Jiayi Weng's heads.small / whole_hard experiment. Center the support
// Gram matrix in dual space so we only need the compressed bank in RAM.
export const width=163840,classes=20;
const vector=()=>new Float64Array(classes);
const matrix=()=>Array.from({length:classes},vector);
const weight=Float64Array.from({length:256},(_,i)=>Math.fround((i<128?i:i-256)/Math.fround(5.5*Math.sqrt(width))));
export function gram(bank){
  const g=matrix(),means=vector(),scale2=(5.5**2)*width;
  if(bank.length!==classes*width)throw Error('Unexpected support length');
  for(let i=0;i<classes;i++)for(let j=0;j<=i;j++){
    let total=0;
    for(let k=0,a=i*width,b=j*width;k<width;k++)total+=bank[a+k]*bank[b+k];
    const value=total/scale2;
    g[j][i]=g[i][j]=value;
    means[i]+=value/classes;
    if(i!==j)means[j]+=value/classes;
  }
  const avg=means.reduce((a,b)=>a+b,0)/classes;
  let trace=0;
  for(let i=0;i<classes;i++){
    for(let j=0;j<classes;j++)g[i][j]+=avg-means[i]-means[j];
    trace+=g[i][i];
  }
  return {g,means,avg,lambda:1.5*trace/width};
}
export function cross(bank,q,{means,avg}){
  const v=vector();
  let sum=0;
  for(let i=0;i<classes;i++){
    let total=0;
    for(let j=0;j<width;j++)total+=q[j]*weight[bank[i*width+j]&255];
    sum+=total;
    v[i]=total;
  }
  for(let i=0;i<classes;i++)v[i]+=avg-sum/classes-means[i];
  return v;
}
function dot(x,y){
  let s=0;
  for(let k=0;k<classes;k++)s+=x[k]*y[k];
  return s;
}
// Divide each row and RHS by its sample weight. The result is symmetric
// positive definite. A 20x20 Cholesky solve is enough for each class.
export function fit({g,lambda},cls){
  const a=matrix(),c=vector();
  for(let i=0;i<classes;i++){
    for(let j=0;j<=i;j++){
      let s=g[i][j]+(i===j?lambda/(i===cls?26:31):0);
      for(let k=0;k<j;k++)s-=a[i][k]*a[j][k];
      a[i][j]=i===j?Math.sqrt(s):s/a[j][j];
    }
    let x=i===cls?1/26:0;
    for(let j=0;j<i;j++)x-=a[i][j]*c[j];
    c[i]=x/a[i][i];
  }
  for(let i=classes-1;i>=0;i--){
    let x=c[i];
    for(let j=i+1;j<classes;j++)x-=a[j][i]*c[j];
    c[i]=x/a[i][i];
  }
  return {c,sd:Math.hypot(...g.map(row=>dot(row,c)))};
}
export function calibrate(fits){
  const mean=fits.reduce((n,f)=>n+f.sd,0)/classes;
  return fits.map(f=>(mean/Math.max(1e-12,f.sd))**1.1);
}
export function score(crossRow,fit,scale){
  return dot(crossRow,fit.c)*scale;
}
export function ranking(scores){
  return Array.from(scores.keys()).sort((i,j)=>scores[j]-scores[i]);
}
export function reference(bytes,query){
  const view=new DataView(bytes.buffer,bytes.byteOffset+107958+query*80,80);
  return Array.from({length:classes},(_,j)=>view.getFloat32(j*4,true));
}
