// Gymnasium 1.2.3, classic_control. See Gymnasium-LICENSE.txt.
// Observations cross the controller boundary as float32, as in the Python API.
// The continuous state evolves in double precision. No recorded actions or rewards.
import {sin, cos} from './trig.js';
const {PI} = Math;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));

export const environment={
  cart:{name:'CartPole-v1',limit:500},
  mountain:{name:'MountainCar-v0',limit:200}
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

export function simulate(key,initial){
  if(!Object.hasOwn(environment,key))throw Error('Unknown environment');
  return {key, state:initial.slice(),steps:0,score:0, action:null, done:false, terminal:false,
    step(u) {
      if(this.done||!Number.isInteger(u)||u<0||u>(key==='cart'?1:2))throw Error('Invalid transition');
      const s=this.state=({cart:cartStep,mountain:carStep})[key](this.state,u);
      const end=this.terminal=key==='mountain'?s[0]>=.5&&s[1]>=0:
        Math.abs(s[0])>2.4||Math.abs(s[2])>12*2*PI/360;
      this.action=u;
      ++this.steps;
      this.done=end||this.steps===environment[key].limit;
      this.reward=key==='cart'?1:-1;
      this.score+=this.reward;
    }
  };
}
