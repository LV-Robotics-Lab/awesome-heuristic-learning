import {invoke} from '../calls.js';
// Speech Commands 0.01, 562-byte classifier by LotusDecoder. Independent
// numerical implementation. The 183 unsigned bytes come from the cited post.
import {inputs} from './inputs.js?v=list';
const tau=2*Math.PI;
export const bytes=Uint8Array.from(inputs.key.match(/../g),v=>parseInt(v,16));
const pow=(byte,n)=>Number(BigInt.asIntN(64,BigInt(byte)**BigInt(n)));
const bands=Array.from({length:18},(_,i)=>Math.floor((i+3)**2/3));
const hann=Float64Array.from({length:320},(_,i)=>.5-.5*Math.cos(tau*i/319));
const real=Float64Array.from(hann,(_,i)=>Math.cos(tau*i/320));
const imag=Float64Array.from(hann,(_,i)=>-Math.sin(tau*i/320));
const reverse=Array.from({length:64},(_,i)=>parseInt(i.toString(2).padStart(6,'0').split('').reverse().join(''),2));
function spectrum(x){
  // 320 = 5 × 64. Five interleaved radix-2 transforms and a final radix-5 stage.
  const r=new Float64Array(320),q=new Float64Array(320);
  const features=new Float64Array(900);
  for(let t=0;t<50;t++){
    q.fill(0);
    for(let a=0;a<5;a++){
      const base=a*64;
      for(let i=0;i<64;i++){
        const p=5*i+a;
        r[base+reverse[i]]=hann[p]*x[t*320+p];
      }
      for(let m=2;m<=64;m*=2){
        for(let j=0;j<64;j+=m)for(let k=0;k<m/2;k++){
          const lo=base+j+k,hi=lo+m/2,ph=320/m*k;
          const a0=real[ph]*r[hi]-imag[ph]*q[hi],b0=imag[ph]*r[hi]+real[ph]*q[hi];
          r[hi]=r[lo]-a0;q[hi]=q[lo]-b0;
          r[lo]+=a0;q[lo]+=b0;
        }
      }
    }
    let b=0;
    for(let k=bands[0];k<=160;k++){
      if(k===bands[b+1])b++;
      let re=0,im=0;
      for(let a=0;a<5;a++){
        const p=64*a+(k%64),s=k*a%320;
        re+=real[s]*r[p]-imag[s]*q[p];
        im+=real[s]*q[p]+imag[s]*r[p];
      }
      features[t*18+b]+=Math.sqrt(re*re+im*im);
    }
  }
  return features;
}
function center(h){
  for(let i=0;i<10;i++){
    let sum=0;
    for(let b=0;b<18;b++)sum+=h[i*18+b];
    for(let b=0;b<18;b++)h[i*18+b]-=sum/18;
  }
  for(let b=0;b<18;b++){
    let sum=0;
    for(let i=0;i<10;i++)sum+=h[i*18+b];
    for(let i=0;i<10;i++)h[i*18+b]-=sum/20;
  }
}
export function* classify(samples,s){
  const x=new Float64Array(16000);
  let min=Infinity,max=-Infinity;
  for(let i=0;i<Math.min(samples.length,16000);i++){
    x[i]=samples[i]/32768;
    min=Math.min(min,x[i]);max=Math.max(max,x[i]);
  }
  yield {line:0,value:samples.length+' · int16'};
  s.guess=10;
  yield {line:1,value:'min '+min.toFixed(4)+'   max '+max.toFixed(4)};
  if(min<max){
    yield {line:2,value:'50 × 320'};
    const a=s.bands=invoke('spectrum',()=>spectrum(x));
    yield {line:3,value:'50 × 18 · '+a[0].toFixed(4)};
    const e=s.energy=new Float64Array(50);
    let total=0;
    for(let i=0;i<50;i++){
      let sum=0;for(let j=0;j<18;j++)sum+=a[i*18+j];
      e[i]=sum+.01;total+=e[i];
    }
    for(let i=0;i<50;i++)e[i]/=total/50;
    const peak=Math.max(...e);
    yield {line:4,value:'max '+peak.toFixed(4)};
    const h=s.pooled=new Float64Array(180);
    let cumulative=0;
    for(let t=0;t<50;t++){
      cumulative+=e[t];
      for(let i=0;i<10;i++){
        const z=(2+i*5+e[t]/2-cumulative)/5;
        const w=Math.exp(-z*z)*e[t]**.6;
        for(let j=0;j<18;j++)h[i*18+j]+=w*Math.log(a[t*18+j]+.003);
      }
    }
    yield {line:5,value:'10 × 18 · '+h[0].toFixed(4)};
    invoke('center',()=>center(h));
    const f=s.features=[...h,6,peak,9/peak];
    yield {line:6,value:f.length+' · '+f[0].toFixed(4)};
    yield {line:7,value:bytes.length+' B'};
    const W=Array.from({length:12},(_,i)=>Float64Array.from(bytes,b=>invoke('pow',()=>pow(b,i+11))));
    yield {line:8,value:'12 × 183 · '+W[0][0].toExponential(5)};
    s.scores=W.map(row=>row.reduce((sum,w,i)=>sum+w*f[i],0));
    yield {line:9,value:'max '+Math.max(...s.scores).toExponential(5)};
    s.guess=s.scores.indexOf(Math.max(...s.scores));
  }
  s.result=s.guess;
  yield {line:10,value:s.guess+' · '+inputs.labels[s.guess]};
  return true;
}
