import {cos} from './trig.js';
// The planning grid uses NumPy float32 arrays. The simulator itself does not.
const f=Math.fround, size=301, cells=size*size, horizon=200;
const bound=(x,l,h)=>Math.max(l,Math.min(h,x));
const even=x=>x%1===.5?2*Math.round((x-.5)/2):Math.round(x);
const posScale=f(300/(.6-(-1.2))),velScale=f(300/.14);
export const cell=(x,v)=>[
  bound(even((x+1.2)/(.6-(-1.2))*300),0,300),
  bound(even((v+.07)/.14*300),0,300)
];
let plan=null;
export function planner() {
  if(plan)return plan;
  // Reuse identical one-step physics at all 200 horizons.
  const to=new Int32Array(cells*3);
  for(let i=0;i<size;i++){
    const x=f(-1.2+i*((.6-(-1.2))/300)),slope=f(f(.0025)*f(cos(f(3*x))));
    for(let j=0;j<size;j++){
      const v=f(-.07+j*(.14/300));
      for(let u=0;u<3;u++){
        let nextV=bound(f(f(v+f((u-1)*.001))-slope),f(-.07),f(.07));
        const nextX=bound(f(x+nextV),f(-1.2),f(.6));
        if(nextX<=f(-1.2)&&nextV<0)nextV=0;
        const ix=even(f(f(nextX-f(-1.2))*posScale));
        const iv=even(f(f(nextV-f(-.07))*velScale));
        to[3*(i*size+j)+u]=nextX>=.5?cells:ix*size+iv;
      }
    }
  }
  plan=new Uint8Array(horizon*cells);
  // Score = minus remaining steps. Position "cells" is the zero-cost goal.
  let a=new Int16Array(cells+1),b=new Int16Array(cells+1);
  for(let t=horizon-1;t>=0;t--){
    for(let p=0;p<cells;p++){
      const l=a[to[3*p]],c=a[to[3*p+1]],r=a[to[3*p+2]];
      const best=Math.max(l,c,r);
      b[p]=best-1;
      plan[t*cells+p]=l===best?0:c===best?1:2;
    }
    [a,b]=[b,a];
  }
  return plan;
}
export const actionAt=(t,i,j)=>planner()[Math.min(t,horizon-1)*cells+i*size+j];
