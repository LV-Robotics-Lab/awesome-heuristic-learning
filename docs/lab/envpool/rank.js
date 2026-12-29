// Finite 1-D double scores. Match the tie order of the non-x86 argsort in
// NumPy 2.2.6 (numpy/_core/src/npysort/quicksort.cpp and npysort_heapsort.h).
// Copyright (c) 2005-2024, NumPy Developers. See NumPy-LICENSE.txt.
export function bestEight(values) {
  if (values.length !== 509 || !values.every(Number.isFinite)) {
    throw Error('Expected 509 finite first-action scores');
  }
  const indices = Array.from(values, (_, i) => i);
  const at = i => values[indices[i]];
  function swap(i,j) {
    const a=indices[i];
    indices[i]=indices[j];indices[j]=a;
  }
  function heap(lo,hi) {
    function sink(i,n) {
      let child;
      while ((child=i*2+1)<n) {
        if (child+1<n && at(lo+child)<at(lo+child+1))child++;
        if (at(lo+i)>=at(lo+child))break;
        swap(lo+i,lo+child);
        i=child;
      }
    }
    let n=hi-lo+1;
    for (let i=(n>>1)-1;i>=0;i--)sink(i,n);
    while (n>1) {
      swap(lo,lo+(--n));
      sink(0,n);
    }
  }
  function sort(lo,hi,remaining) {
    if (remaining<0)return heap(lo,hi);
    while (hi-lo>15) {
      const mid=(lo+hi)>>1;
      if(at(mid)<at(lo))swap(mid,lo);
      if(at(hi)<at(mid))swap(hi,mid);
      if(at(mid)<at(lo))swap(mid,lo);
      const pivot=at(mid);
      swap(mid,hi-1);
      let left=lo,right=hi-1;
      for (;;) {
        while(at(++left)<pivot){}
        while(at(--right)>pivot){}
        if(left>=right)break;
        swap(left,right);
      }
      swap(left,hi-1);
      remaining--;
      if(left-lo<hi-left){
        sort(left+1,hi,remaining);
        hi=left-1;
      }else{
        sort(lo,left-1,remaining);
        lo=left+1;
      }
    }
    for(let i=lo+1;i<=hi;i++){
      for(let j=i;j>lo&&at(j)<at(j-1);j--)swap(j-1,j);
    }
  }
  sort(0,indices.length-1,2*Math.floor(Math.log2(indices.length)));
  return indices.slice(-8);
}
