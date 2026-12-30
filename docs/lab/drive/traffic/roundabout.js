// Independent implementation of ziangit's 998-byte roundabout policy.
// The planner's approximate radii differ from the actual road geometry.
import {invoke,nested} from '../../calls.js';
const {min,max,sqrt}=Math;
const measure=(key,value)=>({key,value});
const lengths=[.45,.9,1.35,1.8,2.3,2.8];

function arc(x,y,u,v,dt,ego,radius){
  const path=[[x,y]];
  for(let i=0;i<5;i++){
    const d=x*x+y*y;
    if(d>49&&d<780&&!(ego&&y< -17.5&&v< -2)){
      const speed=sqrt(u*u+v*v);
      if(speed>.3){
        const r=sqrt(d),radial=(radius-r)*.32/r;
        u=.58*u+.42*(y*speed/r+x*radial);
        v=.58*v+.42*(-x*speed/r+y*radial);
      }
    }
    x+=u*(dt*.2);y+=v*(dt*.2);
    path.push([x,y]);
  }
  return path;
}
function* unsafe(a,speed,buffer){
  const {x,y,u,v,r,dx,dy}=a.ego;
  const radius=r<18.5?16:20; yield measure('radii',[radius,20]);
  for(const car of a.cars){
    const {p,q,vx,vy,id}=car;
    const behind=(p-x)*dx+(q-y)*dy< -5; yield measure('behind',[id,behind]);
    if(behind)continue;
    for(const h of lengths){
      const k=a.current={id,h,speed,buffer};
      const ux=.35*u+.65*dx*speed,uy=.35*v+.65*dy*speed;
      k.ego=invoke('arc',()=>arc(x,y,ux,uy,h,true,radius)); yield measure('egoArc',[speed,h,...k.ego.at(-1)]);
      k.other=invoke('arc',()=>arc(p,q,vx,vy,h,false,20)); yield measure('otherArc',[id,h,...k.other.at(-1)]);
      const [xx,yy]=k.ego.at(-1),[px,py]=k.other.at(-1);
      const d=(xx-px)**2+(yy-py)**2;k.distance=sqrt(d); yield measure('distance',[k.distance,buffer]);
      k.risky=d<buffer*buffer; yield measure('conflict',k.risky);
      if(k.risky)return true;
    }
  }
  return false;
}
export function* roundabout(a){
  const input=a.obs;
  const x=input[1]*100,y=input[2]*100,u=input[3]*15,v=input[4]*15; yield measure('position',[x,y,u,v]);
  const r=sqrt(x*x+y*y),speed=sqrt(u*u+v*v); yield measure('norm',[r,speed]);
  const [dx,dy]=speed>.4?[u/speed,v/speed]:[0,-1]; yield measure('direction',[dx,dy]);
  a.ego={x,y,u,v,r,speed,dx,dy};
  a.cars=[];
  for(let i=5;i<25;i+=5)if(input[i]>.5){
    const p=input[i+1]*100,q=input[i+2]*100,vx=input[i+3]*15,vy=input[i+4]*15;
    a.cars.push({p,q,vx,vy,id:i/5}); yield measure('neighbor',[i/5,p,q,vx,vy]);
  }
  const approaching=r>18.2&&r<28.5&&x>2&&y>3; yield measure('approach',approaching);
  if(approaching){
    let free=true,busy=false;
    for(const {p,q,id} of a.cars){
      const d=sqrt(p*p+q*q);
      if(d>10.5&&d<19.2&&(p-x)**2+(q-y)**2<400)free=false;
      if((p>18&&p<62&&q> -14&&q<10)||(d>18&&p>14&&q> -15&&q<14))busy=true;
      a.check={id,free,busy}; yield measure('bypass',[id,free,busy]);
    }
    if(free&&busy){
      a.action=0; yield measure('inside',a.action);
      return a.action;
    }
  }
  const now=yield* nested('unsafe',unsafe(a,max(2,speed),10.8));
  a.stop=now; yield measure('braking',now);
  if(now)a.action=4;
  else{
    const fast=yield* nested('unsafe',unsafe(a,min(16,speed+6.5),12.2));
    a.action=fast?1:3; yield measure('faster',a.action);
  }
  const decision=a.action; yield measure('choice',decision);
  return decision;
}
