// Independent implementation of the image and command interface. The caller
// supplies only a task name, a camera request and a pair-of-tools command sink.
import {invoke,nested} from '../calls.js';
import {letter,scan,present,plus,rotate,xy} from './vision.js';
const {ceil,cos,PI,abs,atan2,hypot}=Math;
const mod=(x,n)=>((x%n)+n)%n;
const toCommand=([x,y],a,z,g)=>[x/1000,y/1000,z/1000,a,g/1000];
const arm=i=>i?'R':'L';
function angles(i,p,q,r,t){
  const az=([x,y])=>atan2((i?114:-114)-x,y+337);
  const ap=az(p),aq=az(q);
  let best=Infinity,a,b;
  for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
    if((u-v)%2)continue;
    const from=r+u*PI,to=t+v*PI;
    const score=Math.max(abs(ap-from),abs(aq-to))+.02*abs(to-from);
    if(score<best){best=score;a=from;b=to}
  }
  return [a,b];
}
export function* play(task,camera,command,mark,planner){
  let retries=0;
  const overhead=()=>nested('top',camera('top'));
  const img=yield* overhead();
  const {goal,items}=yield* nested('scan',scan(task,img,mark));
  const homes=[goal?[[-350,-106],0,184,34]:[[-224,-126],-PI/2,160,34],[[350,-106],0,184,34]];
  const pair=homes.map(p=>toCommand(...p));
  const send=()=>nested('drive',command(pair));
  function* path(i,steps){
    for(const [p,yaw,z,gap,minimum=0] of steps){
      const start=pair[i],end=toCommand(p,yaw,z,gap);
      const travel=hypot(end[0]-start[0],end[1]-start[1],end[2]-start[2]);
      let n=Math.max(10,ceil(travel*205),ceil(abs(yaw-start[3])*38),minimum);
      if(planner)n=yield* nested('timing',planner.timing(task,n,retries,mark));
      yield mark('waypoint',arm(i)+' · '+xy([...p,z])+' mm · '+n+'+4');
      for(let j=1;j<=n;j++){
        const f=(1-cos(PI*j/n))*.5;
        pair[i]=start.map((x,k)=>x+f*(end[k]-x));
        yield mark('blend',j+'/'+n+' · '+xy(pair[i].slice(0,3).map(x=>1000*x))+' mm');
        yield* send();
      }
      for(let j=1;j<=4;j++){
        yield mark('hold',arm(i)+' · '+j+'/4');
        yield* send();
      }
    }
  }
  const move=(i,...steps)=>nested('path',path(i,steps));
  if(!goal){
    const [{p,angle}]=items;
    const lower=mod(angle+PI/4,PI/2)-3*PI/4,upper=mod(angle,PI/2),pre=upper-PI/2;
    yield mark('turn',xy([lower,pre,upper])+' rad');
    const bottom=(z,gap,n)=>[p,lower,z,gap,n],top=(yaw,z,gap,n)=>[p,yaw,z,gap,n];
    yield* move(0,bottom(160,34),bottom(20,34,36),bottom(20,25),bottom(110,25,35));
    yield* move(1,top(pre,205,34),top(pre,140,34,28),top(pre,140,26),
      top(upper,140,26,70),top(upper,140,34),top(upper,205,34),homes[1]);
    yield* move(0,bottom(20.6,25,40),bottom(20.6,34),bottom(170,34),homes[0]);
    return;
  }
  const row=task==='jepa',pen=task==='marker';
  const order=items.map((_,i)=>i).sort((a,b)=>items[a].p[0]-items[b].p[0]);
  const assignment=planner?yield* nested('plan',planner.assign(task,items,goal,homes,order,mark)):null;
  const [z,closed,open,height]=row?[11,4,12,114]:pen?[88,6,19,195]:[33,6,14,195];
  for(let j=0;j<items.length;j++){
    const i=assignment?assignment[j]:row?Number(order.indexOf(j)>=2):j;
    const shift=row?[[14,0],[-14,-11.5],[-14,-16],[-14,4]][j]:[0,0];
    const pitch=(j-(items.length-1)*.5)*(row?79:32);
    const q=plus(goal.p,rotate(plus(shift,[pitch,0]),goal.angle));
    yield mark('assign',(row?'JEPA'[j]:j+1)+' → '+arm(i)+' · '+xy(q)+' mm');
    let p,a,b;
    for(let attempt=1;attempt<=5;attempt++){
      const item=items[j];
      p=plus(item.p,rotate(shift,item.angle));
      [a,b]=planner?yield* nested('choose_yaws',planner.yaws(i,pair[i],homes[i],p,q,item.angle,goal.angle,mark)):
        invoke('choose_angles',()=>angles(i,p,q,item.angle,goal.angle));
      yield mark('angles',attempt+' · '+xy([a,b])+' rad');
      yield* move(i,[p,a,190,open],[p,a,z+29,open,35]);
      if(!row)break;
      for(let k=1;k<=7;k++){
        yield mark('wait',k+'/7');
        yield* send();
      }
      const wrist=yield* nested('wrist',camera('wrist'+i));
      const {votes,ok}=invoke('present',()=>present(wrist,j));
      yield mark('votes','JEPA'[j]+' · '+votes+'/68 > 85% · '+ok,false,false,{id:j,hits:votes,ok});
      if(ok)break;
      retries++;
      yield mark('retry','JEPA'[j]+' · '+attempt+'/5');
      yield* move(i,[p,a,170,open],homes[i]);
      items[j]=yield* nested('letter',letter(yield* overhead(),j,mark));
      if(attempt===5)throw Error('lost grasp');
    }
    const crossing=pen?Math.max(140,ceil(105*abs(b-a))):64;
    yield mark('carry',arm(i)+' · '+closed+' mm · '+crossing);
    yield* move(i,[p,a,z,open,18],[p,a,z,closed],[p,a,height,closed,48],
      [q,b,height,closed,crossing],[q,b,z+64,closed,40],[q,b,z+.6,closed,36],
      [q,b,z+.6,open,pen?22:10],[q,b,height,open,44],homes[i]);
  }
  if(task==='buds'){
    const t=goal.angle,p=plus(goal.p,rotate([0,60],t)),q=plus(goal.p,rotate([0,-6],t));
    const a=planner?yield* nested('choose_lid',planner.lid(pair[1],homes[1],p,q,t,mark)):t;
    yield mark('lid',xy(p)+' → '+xy(q)+' mm');
    yield* move(1,[p,a,160,6],[p,a,72,6],[q,a,72,6,44],[q,a,170,6],homes[1]);
  }
}
