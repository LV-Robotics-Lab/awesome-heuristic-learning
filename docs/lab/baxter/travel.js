// Gallery player. Distances are Euclidean lengths in 14 joint coordinates.
// Traverse the checked path in eight seconds of nominal display time.
// No robot dynamics, velocity limits, torques or timing scores are inferred.
export function measure(q){
  const n=q.length/14;
  const cumulative=new Float64Array(n);
  for(let i=1;i<n;i++){
    let w=0;
    for(let j=0;j<14;j++)w+=(q[14*i+j]-q[14*(i-1)+j])**2;
    cumulative[i]=cumulative[i-1]+Math.sqrt(w);
  }
  return cumulative;
}

export function* travel(path,arc,frames=200){
  const length=arc.at(-1);
  for(let frame=0,i=1;frame<=frames;frame++){
    const d=length*frame/frames;
    while(i<arc.length-1 && arc[i]<d) i++;
    const u=(d-arc[i-1])/(arc[i]-arc[i-1]||1);
    const q=new Float32Array(14);
    for(let j=0;j<14;j++){
      const a=path[14*(i-1)+j], b=path[14*i+j];
      q[j]=a+u*(b-a);
    }
    yield {frame,total:frames,q,d,i};
  }
}
