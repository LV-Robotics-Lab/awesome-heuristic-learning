import {invoke} from '../calls.js';
// Speech Commands 0.01, 562-byte classifier by LotusDecoder. Independent
// numerical implementation. The 183 unsigned bytes come from the cited post.
import {inputs} from './inputs.js?v=list';
const tau=2*Math.PI;
const decodeKey=hex=>Uint8Array.from(hex.match(/../g),v=>parseInt(v,16));
export const bytes=decodeKey(inputs.key);
const pow=(byte,n)=>BigInt.asIntN(64,BigInt(byte)**BigInt(n));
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
function center(pooled){
  const h=pooled.slice();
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
  return h;
}
function appendPeakFeatures(v,e){
  const peak=invoke('Math.max',()=>Math.max(...e));
  return [...v,6,peak,9/peak];
}
function energy(a){
  const e=new Float64Array(50);
  let total=0;
  for(let i=0;i<50;i++){
    let sum=0;for(let j=0;j<18;j++)sum+=a[i*18+j];
    e[i]=sum+.01;total+=e[i];
  }
  for(let i=0;i<50;i++)e[i]/=total/50;
  return e;
}
function warp(a,e){
  const h=new Float64Array(180);
  let cumulative=0;
  for(let t=0;t<50;t++){
    cumulative+=e[t];
    for(let i=0;i<10;i++){
      const z=(2+i*5+e[t]/2-cumulative)/5;
      const w=Math.exp(-z*z)*e[t]**.6;
      for(let j=0;j<18;j++)h[i*18+j]+=w*Math.log(a[t*18+j]+.003);
    }
  }
  return h;
}
export function* classify(samples,s){
  // Test the original samples before padding. A padded constant is not flat.
  Object.assign(s,{bands:null,energy:null,pooled:null,features:null,key:null,
    weights:null,scores:null,guess:null,result:null,active:null});
  const emit=(line,value,hold=0)=>{s.phase=line;return {line,value,hold}};
  const n=Math.min(samples.length,16000);
  const x=s.signal=invoke('pcm16',()=>Float64Array.from(samples.subarray(0,n),v=>v/32768));
  yield emit(0,n+' · int16');
  s.guess=10;
  yield emit(1,'10 · '+inputs.labels[10]);
  let min=Infinity,max=-Infinity;
  for(const v of x){min=Math.min(min,v);max=Math.max(max,v)}
  s.active=min<max;
  yield emit(2,n?min.toFixed(4)+' < '+max.toFixed(4)+'   '+s.active:'0 · false',.13);
  if(s.active){
    const frames=s.signal=invoke('pad_or_crop',()=>{const f=new Float64Array(16000);f.set(x);return f});
    yield emit(3,'50 × 320');
    const a=s.bands=invoke('spectrum',()=>spectrum(frames));
    yield emit(4,'50 × 18 · '+a[0].toFixed(4),.16);
    const e=s.energy=invoke('energy',()=>energy(a));
    yield emit(5,'max '+Math.max(...e).toFixed(4));
    const h=s.pooled=invoke('warp',()=>warp(a,e));
    yield emit(6,'10 × 18 · '+h[0].toFixed(4));
    const centered=invoke('center',()=>center(h));
    const f=s.features=invoke('append_peak_features',()=>appendPeakFeatures(centered,e));
    yield emit(7,f.length+' · '+f[0].toFixed(4));
    const key=s.key=invoke('decodeKey',()=>decodeKey(inputs.key));
    yield emit(8,key.length+' B');
    // Keep the signed integers intact for inspection. Cast at the dot product.
    const W=s.weights=Array.from({length:12},(_,i)=>Array.from(key,b=>invoke('pow',()=>pow(b,i+11))));
    yield emit(9,'12 × 183 · '+W[0][0],.16);
    s.scores=invoke('matvec',()=>W.map(row=>invoke('dot',()=>row.reduce((sum,w,i)=>sum+Number(w)*f[i],0))));
    yield emit(10,'max '+Math.max(...s.scores).toExponential(5),.19);
    s.guess=invoke('argmax',()=>{
      const best=invoke('Math.max',()=>Math.max(...s.scores));
      return invoke('scores.indexOf',()=>s.scores.indexOf(best));
    });
    yield emit(11,s.guess+' · '+inputs.labels[s.guess]);
  }
  s.result=s.guess;
  yield emit(12,s.result+' · '+inputs.labels[s.result]);
  return true;
}
