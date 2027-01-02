// Independent JS implementation of the 810-byte generator's arithmetic.
// The model file stores the 128 unsigned control parameters, not trajectories.
export const faces='RLBFUD';
export const clip=(x,l,h)=>Math.min(h,Math.max(l,x));
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const product=(a,b)=>I.map((_,i)=>{
  const row=i-i%4,j=i%4;
  return a[row]*b[j]+a[row+1]*b[j+4]+a[row+2]*b[j+8]+a[row+3]*b[j+12];
});
const linear=(a,b,u)=>a.map((x,i)=>x+u*b[i]);
function swing(p,v){
  const r=p.slice();
  for(const row of [4,0]){
    const radians=v[row/4]/45*Math.PI/2,c=Math.cos(radians),s=Math.sin(radians);
    for(let j=0;j<4;j++){
      const a=r[row+j],b=r[j+8];
      r[row+j]=c*a-s*b;r[j+8]=s*a+c*b;
    }
  }
  return r;
}
function feedback(X,drift,shift,width,active){
  const straight=X.map(Math.round);
  const local=product(X,I.map((_,k)=>straight[k%4*4+(k>>2)]));
  const residual=local.map((x,k)=>(x-I[k])/74+drift[k]*.5);
  const out=shift.map((s,i)=>width[i]>1?I:width[1-i]>1?linear(s,product(residual,s),-1):s);
  if(active){
    const reaction=residual.map((x,k)=>[1,4,10,15].includes(k)?5*x:0);
    out[1]=linear(out[1],product(reaction,out[1]),-1);
  }
  return {straight,residual,out};
}
export function* control(bytes,moves,log,call){
  const p=bytes.map(x=>x/35-2),left=p.slice(0,16),right=p.slice(16,32),back=p.slice(32,48);
  const v=[21,20,20,20];
  let basis=I,phase=p.slice(3),turn=1,progress=1,shift=[I,I];
  log(1,()=>bytes.length+' B');
  for(let index=0;index<moves.length;){
    const face=moves[index],pivot=Math.round(phase[face]),sign=face%2?-1:1,column=face>>1;
    const [x,y,z]=[0,4,8].map(i=>sign*basis[i+column]);
    turn=+(z>turn);
    log(2,()=>faces[face]+' · '+[x,y,z].join(' '));
    for(let step=0;step<8;step++){
      const active=turn===1&&step===3;
      let rest=0,tilt=I.map(()=>0);
      log(3,()=>step+' / 7');
      while(active*progress<.94&&rest/29-active<.94){
        progress=phase[face]-pivot;
        const target=[45*(turn+x*x),45*(turn*(1-progress)+(step>=4?(y||+(z<1)):0))-(6+rest/5)*active,
          2*step*(step-7)+20,!turn&&[3,4].includes(step)?20:0];
        let sq=0;
        target.forEach((u,i)=>{const d=u-v[i];v[i]+=clip(d,-1,1);sq+=d*d});
        if(sq<.01)rest++;
        const width=v.slice(2).map(u=>u/10);
        log(4,()=>v.map(x=>x.toFixed(1)).join(' '));
        const rotated=log(5,()=>call('swing',()=>swing(right,v)),()=>v[1].toFixed(1)+' × 2°');
        const hands=log(6,()=>[rotated,product(linear(I,tilt,-15),left)].map((base,i)=>({
          matrix:product(product(shift[i],base),linear(I,back,Math.max(0,width[i]-1))),
          fingers:p.slice(48+20*i,68+20*i).map((a,j)=>a-clip(width[i],0,1)*p[88+i*20+j])
        })),a=>a.map(h=>h.fingers[0].toFixed(3)).join(' / ')+' rad');
        const snapshot=yield {hands,index,face,step,turn,progress};
        phase=snapshot.angles;
        const correction=log(7,()=>call('feedback',()=>feedback(snapshot.X,tilt,shift,width,active)),
          c=>c.residual[3].toExponential(3));
        basis=correction.straight;tilt=correction.residual;shift=correction.out;
      }
      if(active)shift=[I,I];
    }
    if(progress>.5)index++;
    log(8,()=>index+' / '+moves.length);
  }
}
