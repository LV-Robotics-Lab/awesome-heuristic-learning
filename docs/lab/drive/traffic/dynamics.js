// MIT, adapted from the two default HighwayEnv 1.12.2 tasks. In particular,
// vehicle/{kinematics,behavior,controller,objects}.py, road/road.py and utils.py.
// See HighwayEnv-LICENSE.txt and NOTICE.md.
import {clip,round,wrap,follow,gap,nearby,reachable,nearest,observe,onLane,velocity} from './roads.js';
import {invoke,nested} from '../../calls.js';

const {sin,cos,tan,atan,asin,PI,sqrt,max,min,abs,sign}=Math;
const measure=(key,value)=>({key,value});
const nz=x=>abs(x)>.01?x:x<0?-.01:.01;
const turn=r=>asin(clip(r,-1,1));

function steering(v){
  const [d,l]=v.target.local(v),speed=nz(v.speed);
  const aim=v.target.heading(d+v.speed*.1);
  const correction=clip(turn(-(1/.6)*l/speed),-PI/4,PI/4);
  const rate=5*wrap(aim+correction-v.a);
  const slip=turn(2.5/speed*rate);
  return clip(atan(2*tan(slip)),-PI/3,PI/3);
}
function driver(s,a){
  const v=s.ego,r=s.speeds;
  if(a===3||a===4){
    const i=clip(round((v.speed-r[0])/(r[2]-r[0])*2),0,2);
    v.speedIndex=clip(i+(a===3?1:-1),0,2);
    v.targetSpeed=r[v.speedIndex];
  }
  invoke('follow',()=>follow(s.net,v));
  if(a===0||a===2){
    const {neighbors,index}=v.target;
    const candidate=neighbors[clip(index+a-1,0,neighbors.length-1)];
    if(reachable(candidate,v))v.target=candidate;
  }
  v.steer=invoke('steering',()=>steering(v));
  v.acc=(1/.6)*(v.targetSpeed-v.speed);
}
function desired(v,w){
  const [x,y]=velocity(v),[u,z]=velocity(w);
  const closing=(x-u)*cos(v.a)+(y-z)*sin(v.a);
  return 10+1.5*v.speed+v.speed*closing/(2*sqrt(15));
}
function idm(params,v,w){
  if(!v)return 0;
  const target=clip(v.targetSpeed,0,v.lane.speed_limit);
  const free=3*(1-(max(v.speed,0)/abs(nz(target)))**params.delta);
  return w?free-3*(desired(v,w)/nz(gap(v,w)))**2:free;
}
function mobil(s,v,next){
  const [ahead,behind]=nearby(s,v,next);
  if(idm(v,behind,v)<-2)return false;
  const gain=idm(v,v,ahead),goal=v.route[0]?.index;
  if(goal!=null){
    return sign(next.index-v.target.index)===sign(goal-v.target.index)&&gain>=-2;
  }
  // HighwayEnv's default politeness coefficient is zero for these tasks.
  const [leader]=nearby(s,v,v.lane);
  return gain-idm(v,v,leader)>=.2;
}
function changeLane(s,v){
  const l=v.lane,t=v.target;
  if(l!==t){
    if(l.from===t.from&&l.to===t.to)for(const w of s.cars){
      if(w===v||w.lane===t||w.target!==t)continue;
      const separation=gap(v,w);
      if(separation>0&&separation<desired(v,w)){v.target=l;break}
    }
    return;
  }
  if(v.timer<=1)return;
  v.timer=0;
  if(abs(v.speed)<1)return;
  for(const next of [l.neighbors[l.index-1],l.neighbors[l.index+1]]){
    if(next&&reachable(next,v)&&invoke('mobil',()=>mobil(s,v,next)))v.target=next;
  }
}
function background(s,v){
  if(v.crash)return;
  invoke('follow',()=>follow(s.net,v));
  invoke('changeLane',()=>changeLane(s,v));
  v.steer=invoke('steering',()=>steering(v));
  const response=lane=>invoke('idm',()=>idm(v,v,nearby(s,v,lane)[0]));
  let acceleration=response(v.lane);
  if(v.lane!==v.target)acceleration=min(acceleration,response(v.target));
  v.acc=clip(acceleration,-6,6);
}
function bicycle(s,v,dt){
  if(v.id)v.timer+=dt;
  if(v.crash){v.steer=0;v.acc=-v.speed}
  if(v.speed>40)v.acc=min(v.acc,40-v.speed);
  if(v.speed< -40)v.acc=max(v.acc,-40-v.speed);
  const beta=atan(.5*tan(v.steer));
  v.x+=v.speed*cos(v.a+beta)*dt;
  v.y+=v.speed*sin(v.a+beta)*dt;
  if(v.impact){
    v.x+=v.impact[0];v.y+=v.impact[1];
    v.crash=true;v.impact=null;
  }
  v.a+=v.speed*sin(beta)/2.5*dt;
  v.speed+=v.acc*dt;
  v.lane=nearest(s.net,v);
}
function corners(v){
  const c=cos(v.a),s=sin(v.a);
  return [[-2.5,-1],[-2.5,1],[2.5,1],[2.5,-1]].map(([x,y])=>[c*x-s*y+v.x,s*x+c*y+v.y]);
}
const sep=(a,b,c,d)=>a<c?c-b:a-d;
function project(points,x,y){
  let lo=Infinity,hi=-Infinity;
  for(const [a,b] of points){
    const v=a*x+b*y;
    if(v<lo)lo=v;
    if(v>hi)hi=v;
  }
  return [lo,hi];
}
// Full swept separating-axis check. The simulator keeps an impending
// translation for use on the following physical frame.
function contact(v,w,dt){
  if(sqrt((v.x-w.x)**2+(v.y-w.y)**2)>sqrt(29)+v.speed*dt)return;
  const a=corners(v),b=corners(w);
  const [vx,vy]=velocity(v),[wx,wy]=velocity(w);
  let d=Infinity,direction=[0,0],touching=true;
  for(const poly of [a,b])for(let i=0;i<4;i++){
    const [x0,y0]=poly[i],[x1,y1]=poly[(i+1)%4];
    const length=sqrt((x1-x0)**2+(y1-y0)**2);
    const x=(y0-y1)/length,y=(x1-x0)/length;
    const [lo,hi]=project(a,x,y),[l,h]=project(b,x,y);
    if(sep(lo,hi,l,h)>0)touching=false;
    const along=x*(vx*dt-wx*dt)+y*(vy*dt-wy*dt);
    const gap=sep(lo+min(0,along),hi+max(0,along),l,h);
    if(gap>0)return;
    if(abs(gap)<d){
      d=abs(gap);
      direction=(v.x-w.x)*x+(v.y-w.y)*y>0?[x,y]:[-x,-y];
    }
  }
  v.impact=direction.map(t=>d*t/2);
  w.impact=v.impact.map(x=>-x);
  if(touching)v.crash=w.crash=true;
}
function collisions(s,dt){
  for(const [i,v] of s.cars.entries()){
    if(i&&!s.ring)break;
    for(let j=i+1;j<s.cars.length;j++)invoke('contact',()=>contact(v,s.cars[j],dt));
  }
}
export function packet(v){
  return [v.x,v.y,v.a,v.speed,v.steer,v.acc,v.targetSpeed,v.timer,v.delta,...(v.impact||[0,0]),
    v.lane.id,v.target.id,+v.crash,+!!v.impact];
}

function* physical(s){
  const v=s.ego,dt=1/s.hz;
  invoke('driver',()=>driver(s)); yield measure('actuator',[v.steer,v.acc,v.target.index,v.targetSpeed]);
  for(const w of s.cars.slice(1))invoke('background',()=>background(s,w)); yield measure('traffic',s.cars.length-1);
  for(const w of s.cars)invoke('bicycle',()=>bicycle(s,w,dt)); yield measure('motion',[v.x,v.y,v.a,v.speed]);
  invoke('collisions',()=>collisions(s,dt)); yield measure('contacts',[v.crash,v.impact]);
  s.steps++; yield measure('clock',[s.steps,dt]);
}

function* reward(s){
  const v=s.ego;
  const road=onLane(v.lane,v.lane.local(v)); yield measure('onRoad',road);
  const debit=v.crash?-1:0; yield measure('penalty',debit);
  if(s.ring){
    const change=s.command===0||s.command===2; yield measure('lateralCost',change);
    const raw=debit+.2*(v.speedIndex/2)-.05*Number(change); yield measure('ringRaw',raw);
    s.reward=(raw+1)/1.2*Number(road); yield measure('ringReward',s.reward);
  }else{
    const progress=clip((v.speed*cos(v.a)-20)/10,0,1); yield measure('forward',progress);
    const raw=debit+.1*(v.target.index/2)+.4*progress; yield measure('fastRaw',raw);
    s.reward=(raw+1)/1.5*Number(road); yield measure('fastReward',s.reward);
  }
  s.ended=v.crash; yield measure('terminal',s.ended);
  s.timeout=s.t>=s.limit; yield measure('horizon',s.timeout);
  s.done=s.ended||s.timeout;
}

export function* simulate(s,command){
  const v=s.ego;
  s.command=command;s.t++;
  invoke('driver',()=>driver(s,command)); yield measure('apply',[command,v.target.index,v.targetSpeed]);
  for(let i=0;i<s.hz;i++)yield* nested('physical',physical(s));
  s.obs=invoke('observe',()=>observe(s)); yield measure('sense',s.obs.slice(0,5));
  yield* nested('reward',reward(s));
  s.sumSpeed+=v.speed;
  s.score+=s.reward; yield measure('return',s.score);
}
