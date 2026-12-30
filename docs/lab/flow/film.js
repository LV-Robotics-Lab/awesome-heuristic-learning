import {invoke,nested} from '../calls.js';
import {mt19937} from '../envpool/start.js?v=words';

// The two random inputs are independent. reset() uses Python's randint(0,400)
// once. Each solver step uses NumPy RandomState.uniform for inlet noise.
export const starts=[197,68,28,121];
export const first=750,spacing=50;
const count=1100,dx=.2,eps=1e-8;
const field=()=>new Float64Array(count);
const zeros=()=>new Float64Array(5);
const cap=(x,k=1)=>Math.min(k,Math.max(-k,x));
function inlet(seed){
  const word=mt19937(seed);
  return ()=>{
    const x=((word()>>>5)*67108864+(word()>>>6))/9007199254740992;
    return 1+(-.0005+.001*x);
  };
}
function flux(v,out){
  let left=v[0];
  for(let j=1;j<count-1;j++){
    const slope=v[j+1]-v[j];
    const phi=capPositive((v[j]-v[j-1])/(slope+eps));
    const right=v[j]+.5*phi*slope;
    out[j]=(right-left)/dx;
    left=right;
  }
}
function capPositive(x){return Math.max(0,Math.min(x,1))}

export class Film{
  constructor(data,seed){
    if(data.length!==2*count||!Number.isInteger(starts[seed]))throw Error('Unknown film initial condition');
    this.h=data.slice(0,count);
    this.q=data.slice(count);
    this.rate=field();
    this.dh=field();this.dq=field();
    this.nextH=field();this.nextQ=field();
    this.noise=inlet(seed);
    this.u=zeros();this.prev=zeros();
    this.t=this.total=this.reward=0;
    for(let j=0;j<starts[seed]*50;j++)this.substep(j%50);
  }
  get count(){return this.t}
  observe(){
    const visible=new Float64Array(50);
    for(let i=0;i<50;i++)visible[i]=this.q[first-spacing+i*5];
    return visible;
  }
  command(u){
    this.prev.set(this.u);
    this.u.set(u);
  }
  substep(k){
    const {h,q,rate,dh,dq,nextH,nextQ,prev,u}=this;
    h[0]=this.noise();q[0]=1;
    h[count-1]=h[count-2];q[count-1]=q[count-2];
    flux(q,nextH);
    for(let j=0;j<count;j++)rate[j]=q[j]*q[j]/(h[j]+eps);
    flux(rate,nextQ);
    // Surface tension uses a one-sided third derivative near the outlet.
    const tail=count-1;
    for(let j=1;j<tail;j++){
      let d3;
      if(j<count-3)d3=(-h[j+3]+6*h[j+2]-12*h[j+1]+10*h[j]-3*h[j-1])/(2*dx*dx*dx);
      else if(j===count-3)d3=(h[tail]-3*h[tail-1]+3*h[tail-2]-h[tail-3])/(dx*dx*dx);
      else d3=(-h[tail-3]+3*h[tail-2]-3*h[tail-1]+h[tail])/(dx*dx*dx);
      nextQ[j]=1.2*nextQ[j]-2*(h[j]*(d3+1)-q[j]/(h[j]*h[j]+eps));
    }
    const a=Math.min(k/20,1);
    for(let jet=0;jet<5;jet++){
      const power=5*((1-a)*prev[jet]+a*u[jet]);
      const start=first+jet*spacing-10;
      for(let m=0;m<=20;m++)nextQ[start+m]+=power*(m*(20-m)/100);
    }
    for(let j=1;j<tail;j++){
      h[j]+=.0005*(-3*nextH[j]+dh[j]);
      q[j]+=.0005*(-3*nextQ[j]+dq[j]);
    }
    this.dh=nextH;this.dq=nextQ;
    this.nextH=dh;this.nextQ=dq;
  }
  finish(){
    let cost=0;
    for(let k=0;k<5;k++){
      let change=0;
      for(let j=0;j<spacing;j++)change+=(this.h[first+k*spacing+j]-1)**2;
      cost+=dx*change;
    }
    this.reward=-cost/(5*spacing);
    this.total+=this.reward;
    this.t++;
    if(!Number.isFinite(cost)||this.h.some(v=>Math.abs(v)>25))throw Error('Film outside bounds');
  }
  step(u){
    this.command(u);
    for(let k=0;k<50;k++)this.substep(k);
    this.finish();
  }
  view(){
    return {h:this.h.slice(),q:this.q.slice(),u:this.u.slice(),count:this.t,total:this.total,reward:this.reward};
  }
}

// Match NumPy's short pairwise reduction (eight lanes and the two leftovers).
function mean(q){
  return ((((q[0]-1)+(q[1]-1))+((q[2]-1)+(q[3]-1)))+
    (((q[4]-1)+(q[5]-1))+((q[6]-1)+(q[7]-1)))+(q[8]-1)+(q[9]-1))/10;
}
export class Jets{
  constructor(rule='paper'){
    this.rule=rule;
    this.u=invoke('zeros',()=>zeros());
    this.history=[];
  }
  get taper(){
    return this.weights??=invoke('Float64Array.from',()=>Float64Array.from({length:5},(_,j)=>.95**j));
  }
  *lines(obs){
    const t=this.history.length;
    const windows=invoke('Array.from',()=>Array.from({length:5},(_,j)=>invoke('obs.subarray',()=>obs.subarray(10*j,10*j+10))));
    yield {line:1,windows};
    const m=invoke('Float64Array.from',()=>Float64Array.from(windows,q=>invoke('mean',()=>mean(q))));
    yield {line:2,vector:m};
    const slope=Float64Array.from(windows,q=>q[9]-q[0]);
    yield {line:3,vector:slope};
    const bend=Float64Array.from(windows,q=>q[5]-.5*(q[0]+q[9]));
    yield {line:4,vector:bend};
    const end=Float64Array.from(windows,q=>q[9]-1);
    yield {line:5,vector:end};
    const s=m.map((x,i)=>x-.5847514*slope[i]+.9217264*bend[i]-.2278599*end[i]);
    yield {line:6,vector:s};
    const clipped=invoke('s.map',()=>s.map(x=>invoke('cap',()=>cap(x,5))));
    invoke('history.push',()=>this.history.push(clipped));
    yield {line:7,vector:this.history[t]};
    const past=this.history[this.rule==='instant'?t:invoke('Math.max',()=>Math.max(0,t-11))];
    yield {line:8,vector:past};
    const taper=this.taper;
    const v=invoke('past.map',()=>past.map((x,i)=>-.3475133*x*taper[i]+.0263648));
    yield {line:9,vector:v};
    const raw=invoke('v.map',()=>v.map(x=>Math.abs(x)<.05?0:invoke('cap',()=>cap(x))));
    yield {line:10,vector:raw};
    this.u=this.rule==='off'?invoke('zeros',()=>zeros()):invoke('u.map',()=>this.u.map((x,i)=>invoke('cap',()=>cap(.84*x+(1-.84)*raw[i]))));
    yield {line:11,vector:this.u};
  }
  act(obs){
    if(this.rule==='off')return this.u;
    invoke('Jets.lines',()=>{for(const _ of this.lines(obs)){/* compute all five commands */}});
    return this.u;
  }
}

// Projected trace of the vectorized controller. Each vector entry corresponds
// to a physical jet, indexed from the upstream end of the film.
export const filmLines=[
  'u, history = zeros(5), []',
  'taper = array([.95**j for j in range(5)])',
  'for t in range(400):',
  '    q = obs.reshape(5, 10)',
  '    m = (q - 1).mean(axis=1)',
  '    r = q[:, -1] - q[:, 0]',
  '    c = q[:, 5] - .5 * (q[:, 0] + q[:, -1])',
  '    e = q[:, -1] - 1',
  '    s = m - .5847514*r + .9217264*c - .2278599*e',
  '    history.append(clip(s, -5, 5))',
  '    past = history[max(0, t - 11)]',
  '    v = -.3475133 * past * taper + .0263648',
  '    a = where(abs(v) < .05, 0, clip(v, -1, 1))',
  '    u = clip(.84*u + (1-.84)*a, -1, 1)',
  '    obs, reward, *_ = env.step(u.copy())'
];

export function* filmTrace(pair,rule){
  const env=pair.paper,ref=pair.other;
  const jets=invoke('new Jets',()=>new Jets()),other=invoke('new Jets',()=>new Jets(rule));
  yield {line:0,key:'u',vector:jets.u};
  yield {line:1,key:'taper',vector:jets.taper};
  for(let t=0;t<400;t++){
    pair.t=t;
    yield {line:2,key:'t',value:t};
    for(const e of nested('Jets.lines',jets.lines(invoke('env.observe',()=>env.observe())))){
      yield {...e,key:['','q','m','r','c','e','s','history','past','v','a','u'][e.line],line:e.line+2};
    }
    const command=invoke('u.slice',()=>jets.u.slice());
    invoke('env.command',()=>env.command(command));
    const refObs=invoke('ref.observe',()=>ref.observe());
    const refAction=invoke('other.act',()=>other.act(refObs));
    invoke('ref.command',()=>ref.command(refAction));
    for(let j=0;j<50;j++){
      invoke('env.substep',()=>env.substep(j));
      invoke('ref.substep',()=>ref.substep(j));
      pair.updates++;
      if(j%10===9&&j!==49)yield {line:14,progress:j+1,of:50};
    }
    invoke('env.finish',()=>env.finish());
    invoke('ref.finish',()=>ref.finish());
    yield {line:14,key:'reward',value:env.reward,end:t===399};
  }
}
