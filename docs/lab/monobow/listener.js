// Fan Zhou's window, pitch and stability tests, specialized to one open A string.
import {config} from './config.js';
const n=1440,sr=24000,nf=4096;
const arr=n=>new Float64Array(n);
const times=(len,fn)=>Float64Array.from({length:len},(_,j)=>fn(j));
const hann=times(n,i=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
const cos=times(nf/2,i=>Math.cos(2*Math.PI*i/nf)),sin=times(nf/2,i=>Math.sin(2*Math.PI*i/nf));
function transform(x,y,inverse,counts){
  counts.fft++;
  for(let i=1,j=0;i<nf;i++){
    let bit=nf>>1;
    for(;j&bit;bit>>=1)j^=bit;
    j|=bit;
    if(i<j){
      const a=x[i],b=y[i];x[i]=x[j];y[i]=y[j];x[j]=a;y[j]=b;
    }
  }
  for(let m=2;m<=nf;m*=2){
    const h=m>>1,step=nf/m;
    for(let i=0;i<nf;i+=m){
      for(let j=0;j<h;j++){
        const k=j*step,c=cos[k],s=inverse?sin[k]:-sin[k],u=i+j,v=u+h;
        const a=c*x[v]-s*y[v],b=c*y[v]+s*x[v];
        x[v]=x[u]-a;y[v]=y[u]-b;x[u]+=a;y[u]+=b;
      }
    }
  }
}
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
function quantile(x,p){
  if(!x.length)return null;
  const sorted=x.slice().sort((a,b)=>a-b);
  const u=p*(x.length-1),lo=Math.floor(u);
  return sorted[lo]+(sorted[Math.ceil(u)]-sorted[lo])*(u-lo);
}
function estimate(r,db,counts){
  counts.peaks++;
  if(db< -53)return [0,0];
  const peaks=[];
  let top=0;
  for(let j=Math.ceil(sr/4200);j<r.length-1;j++){
    if(r[j]>=.42&&r[j]>r[j-1]&&r[j]>r[j+1]){peaks.push(j);top=Math.max(top,r[j])}
  }
  if(!peaks.length)return [0,0];
  const threshold=top>=.6?Math.max(.6,.92*top):top;
  const j=peaks.find(i=>r[i]>=threshold),a=r[j-1],b=r[j],c=r[j+1];
  const dx=.5*(a-c)/(a-2*b+c-1e-14);
  return [sr/(j+dx),Math.min(1,b-.25*(a-c)*dx)];
}
export function listen(audio,counts){
  counts.listen++;
  const g=config.gates,x=arr(nf),y=arr(nf),block=arr(n),energy=arr(n+1),rho=arr(253);
  const levels=[],errors=[],pitches=[],track=[];
  let peak=0,hits=0;
  for(const v of audio)peak=Math.max(peak,Math.abs(v));
  if(!Number.isFinite(peak)||audio.length!==60000)throw Error('Invalid microphone buffer');
  for(let start=0;start+n<=audio.length;start+=480){
    const time=(start+n/2)/sr;
    const average=mean(audio.subarray(start,start+n));
    for(let j=0;j<n;j++){
      const a=block[j]=audio[j+start]-average;
      energy[j+1]=energy[j]+a*a;
    }
    const db=10*Math.log10(energy[n]/n+1e-12);
    x.fill(0);x.set(block);y.fill(0);
    transform(x,y,false,counts);
    for(let j=0;j<nf;j++)x[j]=x[j]*x[j]+y[j]*y[j];
    y.fill(0);transform(x,y,true,counts);
    for(let j=0;j<rho.length;j++)rho[j]=2*x[j]/nf/(energy[n-j]+energy[n]-energy[j]+1e-14);
    const [freq,coherence]=estimate(rho,db,counts);
    const cents=freq?1200*Math.log2(Math.max(freq,1)/440):-12000;
    x.fill(0);y.fill(0);
    for(let j=0;j<n;j++)x[j]=block[j]*hann[j];
    transform(x,y,false,counts);
    let power=0,band=0;
    for(let j=0;j<=nf/2;j++){
      const v=x[j]*x[j]+y[j]*y[j];power+=v;
      if(Math.abs(j*sr/nf-440)<36)band+=v;
    }
    const fraction=band/(power+1e-14);
    const usable=Math.abs(cents)<=g.pitch_p95_max&&db>=g.level_min&&db<=g.level_max&&
      fraction>=g.fundamental_min&&coherence>=g.coherence_min;
    if(time>=.3&&time<=2.3){
      if(usable)hits++;
      levels.push(db);errors.push(Math.abs(cents));
      if(freq)pitches.push(freq);
      track.push([time,freq,db,coherence,fraction,usable]);
    }
  }
  const level=mean(levels),stable=hits/track.length,pitch=quantile(pitches,.5);
  const sigma=Math.sqrt(mean(levels.map(v=>(v-level)**2))),p95=quantile(errors,.95);
  const passed=stable>=g.stable_min&&p95<=g.pitch_p95_max&&sigma<=g.level_std_max&&
    level>=g.level_min&&level<=g.level_max&&peak<=g.peak_max;
  return {hits,level,stable,pitch,sigma,p95,peak,passed,track};
}
