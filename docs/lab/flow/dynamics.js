import {CycleLog} from './cycle.js';
import {invoke} from '../calls.js';
import {Tank,Cylinder} from './models.js';
import {Film,filmTrace} from './film.js?v=paths';

// Values printed in Algorithm 12. One copy feeds both the trace and the solver.
export const knots=[-.2568,-.3801,-.4728,-.5179,-.5573,-.5804,-.6006,-.6100,-.6143,
  -.6177,-.6200,-.6218,-.6231,-.6220,-.6203,-.6221,-.6144,-.5729];
export const commands={
  sloshing:[
    'b = sin(pi * linspace(0, 1, 100))',
    'b /= norm(b)',
    'prev = u = 0',
    'for t in range(200):',
    '    p = obs @ b',
    '    d = p - prev if t else 0',
    '    prev = p',
    '    v = clip(-20 * d, -1, 1)',
    '    u = .4 * u + .6 * v',
    '    obs, r, done, *_ = env.step([u])',
    '    if done: break'
  ],
  vortex:[
    'amp = 0.9999516206',
    'K = ['+knots.map(v=>v.toFixed(4)).join(', ')+']',
    'x = linspace(0, 799, len(K))',
    'for t in range(800):',
    '    phase = interp(t, x, K)',
    '    u = (amp, clip(phase, -1, 1))',
    '    _, r, *_ = env.step(u)'
  ]
};

const clip=x=>Math.min(1,Math.max(-1,x));
const event=(line,key,value)=>({line,key,value});

export class Experiment{
  constructor(name,initial,seed=0,reference='off'){
    this.tank=name==='sloshing';
    this.film=name==='film';
    if(!this.tank&&!this.film&&name!=='vortex')throw Error('Unknown experiment');
    const Model=this.film?Film:this.tank?Tank:Cylinder;
    this.paper=new Model(initial,seed);
    this.other=new Model(initial,seed);
    this.t=this.ms=this.updates=0;
    this.index=-1;
    this.done=false;
    this.event={line:-1};
    this.values=[];
    this.log=new CycleLog(this.film?'filmTrace':this.tank?'sloshing':'vortex');
    this.trace=this.film?filmTrace(this,reference):this.tank?this.sloshing():this.vortex();
    this.stepLine=this.film?14:this.tank?9:6;
  }
  *sloshing(){
    const env=this.paper,base=this.other;
    const b=invoke('Float64Array.from',()=>Float64Array.from({length:100},(_,i)=>invoke('Math.sin',()=>Math.sin(Math.PI*i/99))));
    yield event(0,'b[25]',b[25]);
    const norm=invoke('Math.hypot',()=>Math.hypot(...b));
    for(let j=0;j<100;j++)b[j]/=norm;
    yield event(1,'b[25]',b[25]);
    let prev=0,u=0;
    yield event(2,'prev = u',0);
    for(let t=0;t<200;t++){
      this.t=t;
      yield event(3,'t',t);
      const obs=invoke('env.observe',()=>env.observe());
      const p=invoke('obs.reduce',()=>obs.reduce((sum,q,i)=>sum+q*b[i],0));
      yield event(4,'p',p);
      const d=t?p-prev:0;
      yield event(5,'d',d);
      prev=p;
      yield event(6,'prev',prev);
      const v=invoke('clip',()=>clip(-20*d));
      yield event(7,'v',v);
      u=.4*u+.6*v;
      yield event(8,'u',u);
      invoke('env.command',()=>env.command(u));invoke('base.command',()=>base.command(0));
      for(let j=0;j<50;++j){
        invoke('env.integrate',()=>env.integrate(j));invoke('base.integrate',()=>base.integrate(j));
        this.updates++;
        if(j%2===1&&j<49)yield {line:9,progress:j+1,of:50};
      }
      invoke('env.finish',()=>env.finish());invoke('base.finish',()=>base.finish());
      yield event(9,'r',env.reward);
      yield {...event(10,'done',env.done?'True':'False'),end:env.done};
      if(env.done)break;
    }
  }
  *vortex(){
    const env=this.paper,base=this.other;
    const amp=.9999516206;
    yield event(0,'amp',String(amp));
    const K=knots.slice();
    yield event(1,'len(K)',K.length);
    const x=invoke('K.map',()=>K.map((_,i)=>i*(799/(K.length-1))));
    yield event(2,'x[1]',x[1]);
    for(let t=0;t<800;t++){
      this.t=t;
      yield event(3,'t',t);
      const i=Math.min(K.length-2,invoke('Math.floor',()=>Math.floor(t/x[1])));
      const phase=t===799?K.at(-1):K[i]+(K[i+1]-K[i])/(x[i+1]-x[i])*(t-x[i]);
      this.index=i;
      yield event(4,'phase',phase);
      const u=[amp,invoke('clip',()=>clip(phase))];
      yield event(5,'u',u);
      invoke('env.command',()=>env.command(...u));invoke('base.command',()=>base.command(-1,0));
      for(let j=0;j<5;++j){
        invoke('env.integrate',()=>env.integrate());invoke('base.integrate',()=>base.integrate());
        this.updates++;
        if(j<4)yield {line:6,progress:j+1,of:5};
      }
      invoke('env.finish',()=>env.finish());invoke('base.finish',()=>base.finish());
      yield {...event(6,'r',env.reward),end:t===799};
    }
  }
  next(){
    if(this.done)return;
    const e=this.log.next(this.trace).value;
    this.event=e;
    this.values[e.line]=e;
    this.log.record(e,this.t,!e.progress&&e.line===(this.tank?10:this.stepLine));
    this.done=!!e.end;
  }
  line(){
    this.ms=0;
    this.next();
    while(this.event.progress)this.next();
  }
  finishBatch(){
    const target=this.paper.count+(this.film?10:this.tank?1:32);
    while(!this.done&&this.paper.count<target)this.next();
  }
  advance(ms){
    this.ms+=ms;
    // Different presentation clocks. Physics and controller time never change.
    while(!this.done){
      const n=this.event.line;
      const hold=n<0?0:this.film?(n<2?160:n===14?6:3):n<3?200:this.tank?(n===9?12:82):(n===6?6:5);
      if(this.ms<hold)break;
      this.ms-=hold;this.next();
    }
  }
  snapshot(){
    return {execution:this.log.packet,t:this.t,values:this.values,event:this.event,done:this.done,updates:this.updates,
      index:this.index,fields:[this.paper.view(),this.other.view()]};
  }
}

// Binary64 arrays from the official pre-excited state, no later trajectory.
export async function readRelease(name='sloshing'){
  const film=name==='film';
  const r=await fetch(new URL(film?'./film.bin':'./release.bin',import.meta.url));
  if(!r.ok)throw Error('Initial field could not be loaded');
  const b=await r.arrayBuffer();
  const n=film?2200:400;
  if(b.byteLength!==n*8)throw Error('Truncated initial field');
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest('SHA-256',b);
    const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const expected=film?'51f711e845972bde8d3288a5dca12e516216af02211826c60b8ba6705a420159':
      'bb228d3087cec0dd3c51537d97a07c50ec535433811fd1e153bb8cbb8c4c45f0';
    if(hex!==expected)
      throw Error('Initial field differs from the reference');
  }
  const view=new DataView(b);
  return Float64Array.from({length:n},(_,i)=>view.getFloat64(8*i,true));
}
