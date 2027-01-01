// Independent browser implementation of the R05_02 comparison.
// Each // @ marker identifies the actual expression that produced a stop.
const start=1200, end=1670, width=end-start;
export const levels=[35,38,40,45];
export const cutpoints=[36.5,39,42.5];
export const expected='2393d041ddae4dd85059a75a1909f307c4e831306a34e9bdd8f1e24586df5b6b';

function scan(split,i){return split.rows[i];}
function crop(row){return row.subarray(start,end);}
function windowRows(data,call){return data.rows.map(row=>call(crop,row));}
function center(train,labels){
  const mean=new Float64Array(width), y=Float64Array.from(labels,i=>levels[i]);
  const baseline=y.reduce((a,b)=>a+b)/y.length;
  for(const row of train)for(let j=0;j<width;j++)mean[j]+=row[j];
  for(let j=0;j<width;j++)mean[j]/=train.length;
  const variance=new Float64Array(width);
  const centered=train.map((row,i)=>{
    const x=new Float64Array(width);
    for(let j=0;j<width;j++){
      const v=row[j]-mean[j];
      variance[j]+=v*v;
      x[j]=v;
    }
    y[i]-=baseline;
    return x;
  });
  return {centered,y,mean,baseline,variance};
}
function penalty(sumSquares,n){
  return 0.0003*sumSquares.reduce((a,b)=>a+b/n,0);
}
function normalEquations(x,y,alpha){
  // The solver consumes the lower triangle of XᵀX + αI.
  const gram=new Float64Array(width*width), rhs=new Float64Array(width);
  for(let r=0;r<x.length;r++){
    const row=x[r];
    for(let i=0;i<width;i++){
      const v=row[i], offset=i*width;
      rhs[i]+=v*y[r];
      for(let j=0;j<=i;j++)gram[offset+j]+=v*row[j];
    }
  }
  for(let i=0;i<width;i++)gram[i*width+i]+=alpha;
  return {gram,rhs};
}
function cholesky(gram,rhs){
  // Cholesky decomposition, then solve Lz = rhs and Lᵀw = z.
  const w=rhs.slice();
  for(let i=0;i<width;i++){
    const p=i*width;
    for(let j=0;j<=i;j++){
      const q=j*width;
      let a=gram[p+j];
      for(let k=0;k<j;k++)a-=gram[p+k]*gram[q+k];
      if(i===j&&!(a>0))throw Error('Ridge system is not positive definite');
      gram[p+j]=i===j?Math.sqrt(a):a/gram[q+j];
    }
    for(let j=0;j<i;j++)w[i]-=gram[p+j]*w[j];
    w[i]/=gram[p+i];
  }
  for(let i=width-1;i>=0;i--){
    for(let j=i+1;j<width;j++)w[i]-=gram[j*width+i]*w[j];
    w[i]/=gram[i*width+i];
  }
  return w;
}
function dot(x,w){
  let sum=0;
  for(let j=0;j<x.length;j++)sum+=x[j]*w[j];
  return sum;
}
function sumBand(x,mean,w,terms,lo,hi){
  let sum=0;
  for(let j=lo;j<hi;j++){
    terms[j]=(x[j]-mean[j])*w[j];
    sum+=terms[j];
  }
  return sum;
}
function classify(p){
  // searchsorted uses the lower class when a value lands exactly on a cut.
  let i=0;
  while(i<cutpoints.length&&p>cutpoints[i])i++;
  return i;
}
function evaluate(pred,truth){
  let correct=0;
  for(let i=0;i<truth.length;i++)if(pred[i]===truth[i])correct++;
  return correct;
}

export function* execute(train,test,i){
  if(!Number.isInteger(i)||i<0||i>=test.rows.length)throw Error('Invalid test index');
  const calls=[],stack=['execute'];
  const call=(fn,...args)=>{
    stack.push(fn.name);
    const path=stack.join(' › ');
    if(calls.at(-1)?.path===path)calls.at(-1).n++;
    else calls.push({path,n:1});
    try{return fn(...args)}finally{stack.pop()}
  };
  const stop=(pos,data,delay=400,last=false)=>({pos,owner:'execute',calls:calls.splice(0),data,delay,last});
  const raw=call(scan,test,i); // @1
  yield stop(1,{raw,training:train.rows.length,testing:test.rows.length});
  const X=call(windowRows,train,call), Z=call(windowRows,test,call); // @2
  yield stop(2,{from:start,to:end});
  const {centered,y,mean,baseline,variance}=call(center,X,train.labels); // @3
  yield stop(3,{mean,baseline});
  const alpha=call(penalty,variance,X.length); // @4
  yield stop(4,{alpha});
  const {gram,rhs}=call(normalEquations,centered,y,alpha); // @5
  yield stop(5,{cells:gram.length,rhs:rhs.length});
  const w=call(cholesky,gram,rhs); // @6
  yield stop(6,{w});
  const bias=baseline-call(dot,mean,w); // @7
  yield stop(7,{bias});
  const terms=new Float64Array(width);
  let sum=baseline;
  for(let lo=0;lo<width;lo+=10){
    const hi=Math.min(lo+10,width);
    const delta=call(sumBand,Z[i],mean,w,terms,lo,hi); // @8
    sum+=delta;
    yield stop(8,{lo,hi,delta,terms:terms.slice(lo,hi),sum},88);
  }
  const predicted=Float64Array.from(Z,x=>bias+call(dot,x,w)); // @9
  if(Math.abs(sum-predicted[i])>1e-8)throw Error('Centered sum differs from raw dot product');
  yield stop(9,{estimate:predicted[i]},520);
  const pred=Uint8Array.from(predicted,v=>call(classify,v)); // @10
  yield stop(10,{label:pred[i]},650);
  const correct=call(evaluate,pred,test.labels); // @11
  yield stop(11,{correct,count:pred.length,pred,predicted,truth:test.labels[i],truths:test.labels},100,true);
}
