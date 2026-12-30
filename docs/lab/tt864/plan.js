// Independent JavaScript implementation of Tiny Return, two-observation variant.
// A yield marks a completed operation. All exposed numbers are from this solve.
import {invoke} from '../calls.js';
import {add,sub,mul,dot,cross,advance,frame,clip,evaluate,pulse,limits,round8} from './motion.js';
import {squared,update} from './solver.js';

function estimateBounce(shot){
  let t=0;
  while(t<1200 && shot[0][2]>.02){
    shot=advance(shot,.004);
    t+=4;
  }
  const [p,[vx,vy,vz],spin]=shot;
  return [t+24,[p,[.67*vx+.005*spin[1],vy,-vz],spin]];
}
function intercept(plan,ball,t){
  let h=t;
  do{
    ball=advance(ball,.001);
    const bat=frame(evaluate(plan,++h));
    if(dot(sub(ball[0],bat.p),bat.n)<.026)break;
  }while(h<t+399);
  return {ball,h};
}

function template(plan,ms,h){
  const start=16+32*Math.ceil(ms/32);
  const span=Math.max(48,round8(h-start));
  const segments=plan.slice(),base=segments.length;
  if(!ms){
    const half=round8(span/2);
    segments.push(pulse(start,half),pulse(start+half,span-half));
  }else segments.push(pulse(start,span));
  segments.push(pulse(start+span,256));
  function set(d){
    for(let i=0;i<8;i++){
      const release=ms?0:d[i+8];
      segments[base].gain[i]=d[i];
      segments[base+1].gain[i]=release-d[i];
      if(!ms)segments[base+2].gain[i]=-release;
    }
  }
  return {set,segments,start,span};
}

function cost(motion,meeting,params,detail=false){
  motion.set(params);
  const q=evaluate(motion.segments,meeting.h);
  const bat=frame(q),n=bat.n;
  const [pt,v,spin]=meeting.ball;
  const gap=sub(sub(pt,bat.p),mul(n,.026));
  const rel=sub(sub(v,bat.v),mul(cross(spin,n),.02));
  const kick=sub(mul(n,-1.4*dot(rel,n)),mul(rel,.4));
  let ball=[pt,add(v,kick),sub(spin,mul(cross(n,kick),75))];
  let peak;
  const arc=detail?[pt]:null;
  for(let j=0;j<10;j++){
    const dx=j<7?-ball[0][0]/(7-j):(.68-ball[0][0])/(10-j);
    ball=advance(ball,clip(dx/Math.max(2,ball[1][0]),-.07,.18));
    if(detail)arc.push(ball[0]);
    if(j===6)peak=ball[0][2];
  }
  const residual=[...mul(gap,30),dot(gap,n)*100,Math.min(0,peak-.23)*40,ball[0][2]*6,ball[0][1]*2];
  return detail?{q,arc,loss:Math.sqrt(squared(residual)),peak}:residual;
}

// Reject overspeed by scaling both gains of the offending axis. This tests
// the commanded spline. The referee also tests the delayed physical motion.
const safe=limits.map((l,i)=>i<8?l-.02:.94*l);
function constrain(base,motion,next){
  const sample=new Float64Array(32),old=new Float64Array(32);
  let cuts=0;
  for(let k=1;k<motion.span+280;k+=8){
    motion.set(next);
    evaluate(motion.segments,motion.start+k,false,sample);
    evaluate(base,motion.start+k,false,old);
    for(let j=0;j<8;j++){
      let ratio=1;
      for(let i=j;i<32;i+=8)if(Math.abs(sample[i])>safe[i]){
        const z=(Math.sign(sample[i])*safe[i]-old[i])/(sample[i]-old[i]); if(z<ratio)ratio=z;
      }
      next[j]*=ratio;next[8+j]*=ratio;
      if(ratio<1)cuts++;
    }
  }
  return cuts;
}

export function* plan(base,input,ms){
  const [start,obs]=ms?[ms,input]:invoke('estimateBounce',()=>estimateBounce(input));
  yield {op:ms?'bounce':'estimate',start,obs};
  const meeting=invoke('intercept',()=>intercept(base,obs,start));
  yield {op:'meet',...meeting};
  const motion=invoke('template',()=>template(base,ms,meeting.h));
  yield {op:'pulse',start:motion.start,span:motion.span,count:motion.segments.length-base.length};
  let x=new Float64Array(16),damping=4;
  const objective=u=>invoke('residual',()=>cost(motion,meeting,u));
  for(let step=1;step<=18;step++){
    yield {op:"iteration",step};
    const {before,proposed}=invoke('update',()=>update(objective,x,damping));
    yield {op:'solve',step,before,damping};
    const cuts=invoke('constrain',()=>constrain(base,motion,proposed));
    yield {op:'limit',cuts,step};
    const view=invoke('residual',()=>cost(motion,meeting,proposed,true)),accepted=view.loss<before;
    if(accepted)x=proposed;
    damping=accepted?Math.max(.08,damping*.5):damping*5;
    yield {op:'test',step,accepted,...view,before};
  }
  const best=invoke('commit',()=>cost(motion,meeting,x,true));
  yield {op:'commit',...best,start:motion.start,count:motion.segments.length};
  return motion.segments;
}
