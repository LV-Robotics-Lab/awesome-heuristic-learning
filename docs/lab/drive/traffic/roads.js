// MIT, adapted from HighwayEnv 1.12.2 road/lane.py and road/road.py.
// See HighwayEnv-LICENSE.txt. Only StraightLane, SineLane and CircularLane
// occur in the two fixed networks exported in networks.js.
import {roadData} from './networks.js';
import {random} from './random.js';

const {PI,sin,cos,abs,max,min,sqrt,atan2,atan,exp}=Math;
export const clip=(v,a,b)=>max(a,min(b,v));
export function round(x){
  const lo=Math.floor(x);
  return x-lo===.5?lo+(lo&1):Math.round(x);
}
const mod=(a,b)=>{const r=a%b;return r<0?r+b:r};
export const wrap=x=>mod(x+PI,2*PI)-PI;

function shape([from,to,index,kind,config],id){
  const lane={...config,id,from,to,index,kind};
  if(kind==='CircularLane'){
    const {radius:r,start_phase:left,end_phase:right,center:[cx,cy],clockwise}=config;
    const d=clockwise?1:-1;
    lane.length=r*(right-left)*d;
    lane.at=(s,l=0)=>{
      const phi=d*s/r+left;
      return [cx+(r-l*d)*cos(phi),cy+(r-l*d)*sin(phi)];
    };
    lane.heading=s=>d*s/r+left+PI/2*d;
    lane.local=v=>{
      const x=v.x-cx,y=v.y-cy;
      const phi=left+wrap(atan2(y,x)-left);
      return [d*(phi-left)*r,d*(r-sqrt(x*x+y*y))];
    };
  }else{
    const {start:[ax,ay],end:[bx,by],amplitude:A,pulsation:p,phase:b}=config;
    const dx=bx-ax,dy=by-ay,angle=atan2(dy,dx);
    lane.length=sqrt(dx*dx+dy*dy);
    const c=dx/lane.length,k=dy/lane.length;
    const shift=A?s=>A*sin(p*s+b):()=>0;
    lane.at=(s,l=0)=>[ax+s*c-(l+shift(s))*k,ay+s*k+(l+shift(s))*c];
    lane.heading=A?s=>angle+atan(A*p*cos(p*s+b)):()=>angle;
    lane.local=v=>{
      const x=v.x-ax,y=v.y-ay,s=x*c+y*k;
      return [s,-x*k+y*c-shift(s)];
    };
  }
  return lane;
}
function network(data){
  const graph={},lanes=data.map(shape);
  for(const l of lanes){
    const outgoing=graph[l.from]??={};
    l.neighbors=outgoing[l.to]??=[];
    l.neighbors.push(l);
  }
  return {graph,lanes};
}
export const networks=Object.fromEntries(Object.entries(roadData).map(([kind,geometry])=>[kind,network(geometry)]));
const distance=(l,s,y)=>abs(y)+max(0,s-l.length)+max(0,-s);
export function nearest(net,v){
  let rank=Infinity,pick;
  for(const lane of net.lanes){
    const [s,y]=lane.local(v);
    const d=distance(lane,s,y)+abs(wrap(v.a-lane.heading(s)));
    if(d<rank){rank=d;pick=lane}
  }
  return pick;
}
export function onLane(lane,[s,y],margin=0){
  return abs(y)<=lane.width/2+margin&&s>=-5&&s<lane.length+5;
}
export function reachable(lane,v){
  const [s,y]=lane.local(v);
  return !lane.forbidden&&abs(y)<=2*lane.width&&s>=0&&s<lane.length+5;
}
function path(net,lane,goal){
  const open=[[lane.to]];
  while(open.length){
    const nodes=open.shift();
    for(const key of Object.keys(net.graph[nodes.at(-1)]||{}).sort()){
      if(nodes.includes(key))continue;
      const next=nodes.concat(key);
      if(key===goal)return [lane,...nodes.map((from,i)=>({from,to:next[i+1]}))];
      if(net.graph[key])open.push(next);
    }
  }
  return [lane];
}
export function follow(net,v){
  const l=v.target;
  const [s]=l.local(v);
  if(s<=l.length-2.5)return;
  if(v.route[0]?.from===l.from&&v.route[0].to===l.to)v.route.shift();
  const step=v.route[0]?.from===l.to?v.route[0]:null;
  const branches=net.graph[l.to];
  if(!branches)return;
  const [x,y]=l.at(s);
  let best=Infinity;
  for(const segment of step?[branches[step.to]]:Object.values(branches)){
    const keep=l.neighbors.length===segment.length;
    for(const target of keep?[segment[step?.index??l.index]]:segment){
      const gap=distance(target,...target.local({x,y}));
      if(gap<best){v.target=target;best=gap}
    }
  }
}
function place(s,lane,long,speed,goal=null){
  const [x,y]=lane.at(long);
  const id=s.cars.length;
  const v={id,x,y,a:lane.heading(long),speed,targetSpeed:speed,speedIndex:1,
    acc:0,steer:0,crash:false,impact:null,route:[],timer:id?mod((x+y)*PI,1):0};
  v.lane=v.target=nearest(s.net,v);
  if(goal)v.route=path(s.net,v.lane,goal);
  s.cars.push(v);
  return v;
}
function freeway(s,rng){
  for(let i=0;i<21;i++){
    const lane=s.net.lanes[rng.pick3()];
    const speed=i?rng.uniform(21,24):25;
    const spacing=(i?1:1.5)*(12+speed)*exp(-.375);
    const rear=i?s.cars[i-1].x:3*spacing;
    const car=place(s,lane,rear+spacing*rng.uniform(.9,1.1),speed);
    car.delta=i?rng.uniform(3.5,4.5):0;
  }
}
function junction(s,rng){
  const g=s.net.graph;
  place(s,g.ser.ses[0],125,8,'nxs').delta=0;
  const exits=['exr','sxr','nxr'];
  for(const [lane,p] of [[g.we.sx[1],5],[g.we.sx[0],20],[g.we.sx[0],-20],[g.eer.ees[0],50]]){
    const at=p+2*rng.normal(),speed=16+2*rng.normal();
    place(s,lane,at,speed,exits[rng.pick3()]).delta=rng.uniform(3.5,4.5);
  }
}
export function create(kind,seed){
  const ring=kind==='roundabout',rng=random(seed);
  const s={kind,seed,ring,net:networks[kind],cars:[],speeds:ring?[0,8,16]:[20,25,30],
    hz:ring?15:5,limit:ring?11:30,steps:0,t:0,score:0,sumSpeed:0,reward:0,memory:[],done:false};
  if(ring)junction(s,rng);else freeway(s,rng);
  s.rng=rng.record();
  s.ego=s.cars[0];
  s.obs=observe(s);
  return s;
}
export function gap(v,w){
  return v.lane.local(w)[0]-v.lane.local(v)[0];
}
export function nearby(s,v,l){
  const start=l.local(v)[0];
  let leader=null,follower=null,front=Infinity,back=-Infinity;
  for(const car of s.cars){
    if(car===v)continue;
    const local=l.local(car);
    if(!onLane(l,local,1))continue;
    const d=local[0];
    if(d>=start&&d<=front){leader=car;front=d}
    if(d<start&&d>back){follower=car;back=d}
  }
  return [leader,follower];
}
export function velocity(v){
  return [v.speed*cos(v.a),v.speed*sin(v.a)];
}
export function observe(s){
  const v=s.ego;
  const nearby=s.cars.slice(1).filter(w=>(v.x-w.x)**2+(v.y-w.y)**2<40000&&gap(v,w)>-10);
  nearby.sort((a,b)=>abs(gap(v,a))-abs(gap(v,b)));
  s.visible=[v,...nearby.slice(0,4)].map(w=>w.id);
  const ranges=s.ring?[100,100,15,15]:[200,12,80,80];
  const ego=[v.x,v.y,...velocity(v)],obs=new Float32Array(25);
  for(const [i,id] of s.visible.entries()){
    const w=s.cars[id],features=[w.x,w.y,...velocity(w)];
    obs[i*5]=1;
    for(let j=0;j<4;j++){
      const r=ranges[j],value=features[j]-(i&&!s.ring?ego[j]:0);
      obs[i*5+1+j]=clip(-1+(value+r)*2/(r*2),-1,1);
    }
  }
  return obs;
}
