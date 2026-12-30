// Independent implementation of ziangit's 998-byte highway policy.
// Input consists solely of the 5 x 5 observation and one decision's memory.
import {invoke,nested} from '../../calls.js';
import {clip,round} from './roads.js';

const {min,max,abs}=Math;
const measure=(key,value)=>({key,value});
const lane=x=>clip(round(x),0,2);
const actions=[4,0,2,1,3];

function space(cars,x,y,future=0){
  let result=60+300*future;
  for(const [p,,v,l] of cars)if(l===y&&p+2*v*future>x-4*future)
    result=min(result,p+12*v*future-x);
  return result;
}
function mergeRisk(cars,target,depth,origin,speed){
  return cars.some(([p,,v,l])=>{
    if(abs(l-target)!==1)return false;
    const room=lane=>invoke('space',()=>space(cars,p,lane));
    if(room(l)+5>=room(target))return false;
    const here=p+v*depth-origin;
    return here> -5&&here<8+2*(speed-v);
  });
}
function safety(cars,q){
  let margin=q.margin;
  for(const [x,y,v,l] of cars){
    const end=l+(y-l)*.64**q.time;
    if(abs(end-q.y)>=.56+.14*abs(q.lateral))continue;
    const gap=x+v*q.time-q.x;
    const closing=gap>0?max(0,q.v-v):0;
    margin=min(margin,abs(gap-.5)-6-closing*.12);
  }
  return margin;
}

function* project(a,q){
  const count=q.depth===2?8:5;
  for(let j=0;j<count;j++){
    q.time+=.2;
    q.lateral=.4*q.lateral+q.lane-q.y; yield measure('settle',[q.depth,j,q.lateral]);
    q.x+=q.v*.2;q.y+=q.lateral*.2; yield measure('predict',[q.time,q.x,q.y]);
    q.v+=(q.targetSpeed-q.v)/3; yield measure('converge',q.v);
    q.margin=invoke('safety',()=>safety(a.cars,q)); yield measure('margin',q.margin);
    q.points.push([q.x,q.y]);
  }
}

function* solve(a,origin,depth){
  let best={value:-9e9,action:4};
  for(const action of depth===2?actions.slice(0,3):actions){
    a.current=null;
    const shift=action<3?action-1:0;
    const target=origin.lane+shift;
    const legal=target>=0&&target<=2&&shift*(origin.lane-origin.y)<.5; yield measure('legal',[depth,action,target,legal]);
    if(!legal)continue;
    const rank=depth===2?0:lane(origin.v/5-4+Number(action===3)-Number(action===4));
    const q={x:origin.x,y:origin.y,v:origin.v,lateral:origin.lateral,action,lane:target,
      targetSpeed:20+5*rank,depth,time:depth,margin:99,points:[[origin.x,origin.y]]};
    if(!depth)a.candidates.push(q);
    a.current=q; yield measure('candidate',[depth,action,q.targetSpeed]);
    yield* nested('project',project(a,q));
    if(q.margin<0){
      q.value=q.margin*99-9**(6-depth); yield measure('unsafe',q.value);
    }else if(depth===2){
      q.value=-.3*shift*shift; yield measure('escape',q.value);
      return q;
    }else{
      q.risk=invoke('mergeRisk',()=>mergeRisk(a.cars,target,depth,origin.x,q.v)); yield measure('risk',q.risk);
      const clear=invoke('space',()=>space(a.cars,q.x,target,1)); yield measure('ahead',clear);
      const cost=shift*shift*(.04+1.5*Number(q.risk));
      const gain=.04*q.v+.012*target-cost+depth*clear*.005; yield measure('gain',gain);
      q.next=yield* nested('solve',solve(a,q,depth+1));
      a.current=q;
      q.value=gain+.95*q.next.value; yield measure('backup',q.value);
    }
    if(q.value>best.value||q.value===best.value&&action<best.action){
      best=q; yield measure('best',[depth,best.action,best.value]);
    }
  }
  return best;
}
export function* highway(a){
  const input=a.obs;
  const y=input[2]*3,v=input[3]*80,lateral=input[4]*20; yield measure('ego',[y,v,lateral]);
  const cars=a.cars=[];
  for(let i=5;i<25;i+=5)if(input[i]){
    a.row=i/5;
    const x=200*input[i+1],row=y+3*input[i+2],speed=v+80*input[i+3];
    const goal=lane(row+.45*(lateral+20*input[i+4])); yield measure('intent',[x,row,speed,goal]);
    cars.push([x,row,speed,goal]);
  }
  const full=a.t>0&&cars.length===4; yield measure('full',full);
  if(full){
    const reach=max(...cars.map(p=>abs(p[0])))+3; yield measure('reach',reach);
    const extra=a.memory.filter(car=>car[0]>reach); yield measure('unseen',extra);
    cars.push(...extra);
  }
  a.next=cars.slice(0,4).map(([p,,w,l])=>[p+w-v,l,w,l]); yield measure('remember',a.next);
  const start={x:0,y,v,lateral,lane:lane(y)};
  const best=yield* nested('solve',solve(a,start,0));
  a.current=best;
  a.action=best.action; yield measure('choice',[a.action,best.value]);
  return a.action;
}
