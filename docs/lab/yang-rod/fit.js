// Independent browser calibration. Project into an orthonormal basis once.
// Orthogonality preserves the sum of squared residuals over the four probes.
import {basis,transform,kernel} from './solver.js';

function training(runs){
  if(runs.length!==6||!runs.every((r,i)=>r.id===i&&r.train&&r.hz===runs[0].hz))
    throw Error('Expected the six training records');
  return runs.map(run=>{
    const modes=basis.map(()=>new Float64Array(run.count+1));
    const inputs=basis.map(()=>new Float64Array(run.count+1));
    for(let n=0;n<=run.count;n++){
      const y=transform(run.inside(n)),[a,b]=run.ends(n);
      for(let m=0;m<4;m++){
        modes[m][n]=y[m];
        inputs[m][n]=basis[m][0]*a+basis[m][3]*b;
      }
    }
    return {modes,inputs};
  });
}

// For constant loss, prediction = zero-loss response − (c/k) × unit response.
// Solve for c/k analytically at each k. Only the proportional model needs
// a second scalar search, over the ratio β/k.
function objective(batch,dt,law,k,ratio=0){
  const uniform=law==='constant';
  const h=kernel({law,k,loss:ratio*k},dt);
  let ss=0,sw=0,ww=0,total=0;
  for(let m=0;m<4;m++){
    const a=h.decay[m],l=h.left[m]*k,r=h.right[m]*k;
    const b=uniform?basis[m].reduce((x,y)=>x+y,0)*h.area[m]*k:0;
    for(const {modes,inputs} of batch){
      const y=modes[m],u=inputs[m];
      let q=y[0],w=0;
      for(let n=1;n<y.length;n++){
        q=q*a+l*u[n-1]+r*u[n];
        const error=q-y[n];
        ss+=error*error;
        if(uniform){
          w=w*a+b;
          sw+=error*w;
          ww+=w*w;
        }
        total++;
      }
    }
  }
  if(uniform)ratio=Math.max(0,sw/ww);
  const loss=ratio*k;
  const rmse=Math.sqrt(Math.max(0,ss-2*ratio*sw+ratio*ratio*ww)/total);
  return {k,loss,rmse};
}

function search(lo,hi,trial,rounds,observe){
  const phi=(Math.sqrt(5)-1)/2;
  let x=hi-phi*(hi-lo),y=lo+phi*(hi-lo);
  let a=trial(x),b=trial(y);
  for(let i=0;i<rounds;i++){
    if(a.rmse<=b.rmse){
      hi=y;y=x;b=a;
      x=hi-phi*(hi-lo);a=trial(x);
    }else{
      lo=x;x=y;a=b;
      y=lo+phi*(hi-lo);b=trial(y);
    }
    observe?.(i+1,lo,hi,a.rmse<=b.rmse?a:b);
  }
  return a.rmse<=b.rmse?a:b;
}

export function fit(runs,law,observe,wide=false){
  const batch=training(runs),dt=runs[0].dt;
  let evaluations=0;
  const history=[];
  function candidate(k,ratio){
    evaluations++;
    return objective(batch,dt,law,k,ratio);
  }
  function profile(logK){
    const k=Math.exp(logK);
    if(law!=='proportional')return candidate(k,0);
    return search(-12,4,x=>candidate(k,Math.exp(x)),43);
  }
  // Starting at k=1 follows the local basin used by the SciPy comparison.
  // The extra grid tests whether a better training minimum exists far away.
  const lowLimit=1e-5,highLimit=1e7;
  let low=.5,high=2;
  const probes=[];
  function test(k){
    const candidate=profile(Math.log(k));
    probes.push(candidate);
    return candidate.rmse;
  }
  if(wide){
    let min=Infinity,at=1;
    for(const k of [lowLimit,...Array.from({length:40},(_,i)=>2**(i-16)),highLimit]){
      const cost=test(k);
      if(cost<min){at=k;min=cost}
    }
    low=Math.max(lowLimit,at/2);high=Math.min(highLimit,at*2);
  }else{
    let center=1,best=test(center),l=test(low),r=test(high);
    while(Math.min(l,r)<best){
      if(l<r){
        high=center;r=best;center=low;best=l;
        if(low===lowLimit)break;
        low=Math.max(low/2,lowLimit);l=test(low);
      }else{
        low=center;l=best;center=high;best=r;
        if(high===highLimit)break;
        high=Math.min(high*2,highLimit);r=test(high);
      }
    }
  }
  const best=search(Math.log(low),Math.log(high),profile,45,(round,lo,hi,row)=>{
    const update={round,evaluations,low:Math.exp(lo),high:Math.exp(hi),...row};
    history.push(update);
    if(round===1||round%5===0)observe?.(update);
  });
  return {...best,law,evaluations,history,probes,wide,atLimit:best.k>9.99e6||best.k<1.001e-5};
}
