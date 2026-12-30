// Gymnasium 1.2.3, classic_control. See Gymnasium-LICENSE.txt.
// Observations cross the controller boundary as float32, as in the Python API.
// The continuous state evolves in double precision. No recorded actions or rewards.
import {invoke} from '../calls.js';
import {sin, cos} from './trig.js';
const {PI, fround:f} = Math;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));

export const environment={
  lunar:{name:'LunarLander-v3',limit:1000},
  walker:{name:'BipedalWalker-v3',limit:1600},
  cart:{name:'CartPole-v1',limit:500},
  mountain:{name:'MountainCar-v0',limit:200},
  acro:{name:'Acrobot-v1',limit:500}
};

function cartStep([x,v,a,w],u) {
  const s=sin(a), c=cos(a);
  const h=((u?10:-10)+.05*(w*w)*s)/1.1;
  const alpha=(9.8*s-c*h)/(.5*(4/3-.1*(c*c)/1.1));
  const acc=h-.05*alpha*c/1.1;
  return [x+.02*v,v+.02*acc,a+.02*w,w+.02*alpha];
}

function carStep([x,v],u) {
  v=clip(v+((u-1)*.001+cos(3*x)*(-.0025)),-.07,.07);
  x=clip(x+v,-1.2,.6);
  return [x,x===-1.2&&v<0?0:v];
}

// Acrobot-v1, book equations with both links of length and mass one.
function derivative([a,b,v,w],torque){
  const c=cos(b),s=sin(b);
  const d1=.25+(1+.25+c)+1+1, d2=.25+.5*c+1;
  const g2=.5*9.8*cos(a+b-PI/2);
  const g1=-.5*(w*w)*s-w*v*s+1.5*9.8*cos(a-PI/2)+g2;
  const dw=(torque+d2/d1*g1-.5*(v*v)*s-g2)/(1.25-d2*d2/d1);
  return [v,w,-(d2*dw+g1)/d1,dw];
}
function wrap(x){
  while(x>PI)x-=2*PI;
  while(x< -PI)x+=2*PI;
  return x;
}
function acroStep(state,u,strength=1) {
  const torque=(u-1)*strength, dt=.2;
  const slope=(d,h)=>{
    const next=state.map((x,i)=>x+h*d[i]);
    return invoke('derivative',()=>derivative(next,torque));
  };
  const a=invoke('derivative',()=>derivative(state,torque)),b=invoke('slope',()=>slope(a,dt/2)),
    c=invoke('slope',()=>slope(b,dt/2)),d=invoke('slope',()=>slope(c,dt));
  const [p,q,v,w]=state.map((x,i)=>x+dt/6*(a[i]+2*b[i]+2*c[i]+d[i]));
  return [invoke('wrap',()=>wrap(p)),invoke('wrap',()=>wrap(q)),
    invoke('clip',()=>clip(v,-4*PI,4*PI)),invoke('clip',()=>clip(w,-9*PI,9*PI))];
}
export const height=([a,b])=>-cos(a)-cos(a+b);
export function observe(key,s){
  if(key!=='acro')return s.map(f);
  const [a,b,v,w]=s;
  return [cos(a),sin(a),cos(b),sin(b),v,w].map(f);
}
export function simulate(key,initial){
  return {key, state:initial.slice(),strength:1,flips:0,reversed:false,steps:0,score:0, action:null, done:false, terminal:false,
    step(u) {
      if(this.done||!Number.isInteger(u)||u<0||u>(key==='cart'?1:2))throw Error('Invalid transition');
      const advance=({cart:cartStep,mountain:carStep,acro:acroStep})[key];
      const s=this.state=invoke(advance.name,()=>advance(this.state,u,this.strength));
      const end=this.terminal=key==='mountain'?s[0]>=.5&&s[1]>=0:
        key==='cart'?Math.abs(s[0])>2.4||Math.abs(s[2])>12*2*PI/360:invoke('height',()=>height(s))>1;
      this.action=u;this.pending=null;
      ++this.steps;
      this.done=end||this.steps===environment[key].limit;
      this.reward=key==='cart'?1:key==='acro'&&end?0:-1;
      this.score+=this.reward;
    }
  };
}
