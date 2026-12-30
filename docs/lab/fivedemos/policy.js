import {invoke,nested} from '../calls.js';
// Port of run(task, sample, move) by YasinOlin and contributors, MIT.
// Only the sample and move generators cross the boundary into the simulator.
import {rot,add,sub,dist,Stop} from './world.js?v=paths';
const Q=Math.PI/2;
export function* play(table){
  const {task,guard,rev}=table,see=(...a)=>nested('see',table.see(...a)),move=(...a)=>nested('move',table.move(...a));
  function* lift(k,u,v,off,w,h,high,line){
    for(let i=0;i<4;i++){
      let [p,,a]=yield* see(line[0],k);
      const start=add(p,rot(a,u,v));
      yield* move(line[0],start,high,a+off,0,w+5);
      [p,,a]=yield* see(line[1],k);
      const q=add(p,rot(a,u,v));
      if(dist(q,start)>3)continue;
      yield* move(line[1],q,h,a+off,0,w+5);
      const [now,,b]=yield* see(line[2],k);
      if(dist(add(now,rot(b,u,v)),q)>3||Math.cos(b-a)<.996){
        yield* move(line[2],q,high,a+off,0,w+5);
        continue;
      }
      yield* move(line[2],q,h,a+off,0,w-2);
      yield* move(line[3],q,high,a+off,0,w-2);
      if((yield* see(line[3],k))[1]>high-15)return [q,a];
      yield* move(line[3],q,high,a+off,0,w+5);
    }
    throw new Stop('grasp failed: '+k);
  }
  function* insert(k,g,b,v,w,h,high,drop,lines){
    const [grab,turn,walk,center,release]=lines;
    const [q,a]=yield* nested('lift',lift(k,0,v,0,w,h,high,grab));
    yield* move(turn,q,high,a,Q,w-2);
    yield* move(walk,g,high,b,Q,w-2);
    yield* move(walk,g,(high+drop)/2+26,b,Q,w-2);
    const [p]=yield* see(center,k);
    const xy=add(g,sub(g,p));
    yield* move(center,xy,drop,b,Q,w-2);
    yield* move(release,xy,drop,b,Q,w+4);
    yield* move(release,xy,high,b,Q,w+4);
  }
  if(task==='cube'){
    const [start,,yaw]=yield* see(0,'base');
    for(const [z,w] of [[115,39],[18,39],[18,29],[52,29]])yield* move(1,start,z,yaw,-Q,w,1);
    const [xy,z,angle]=yield* see(2,'base');
    const first=rev==='first',p=first?xy:add(start,xy).map(v=>v/2),a=first?angle:(yaw+angle)/2;
    if(z<45)throw new Stop('lower grip');
    for(const [h,w] of [[135,39],[31.7,39],[31.7,29]])yield* move(3,p,z+h,a,0,w);
    let b=a+Q;
    yield* move(4,p,z+31.7,b,0,29);
    const top=(yield* see(5,'top'))[2],base=(yield* see(5,'base'))[2];
    b+=.92*(Q-(top-base));
    yield* move(6,p,z+31.7,b,0,29);
    for(const w of first?[39]:[31,31.6,39])yield* move(7,p,z+31.7,b,0,w);
    yield* move(7,p,160,b,0,39);
    for(const w of [29,39])yield* move(8,p,18,a,-Q,w,1);
    yield* move(8,add(p,rot(a,0,154)),125,a,-Q,39,1);
    yield* move(8,add(p,rot(a,-142)),165,b,0,39);
    return;
  }
  if(task==='disturb'||task==='jepa'){
    const grips={J:[14,6,0,7],E:[-17,15,0,7],P:[-17,-17,0,7],A:[-18.6,-26,-.285,6]};
    for(let i=0;i<12;i++){
      let target;
      for(const k of Object.keys(grips)){
        const [g]=yield* see(0,'goal'+k);
        const [p,,a]=yield* see(1,k);
        if(dist(p,g)>3||Math.abs(a)>.045){target=[k,g];break}
      }
      if(!target){yield* move(7,[230,160],162,0,0,18);return}
      const [k,g]=target,[u,v,off,w]=grips[k];
      yield* nested('lift',lift(k,u,v,off,w,9,75,[2,3,3,3]));
      let q=add(g,[u,v]);
      yield* move(4,q,75,off,0,w-2);
      const [p,,a]=yield* see(5,k);
      q=add(q,sub(g,p));
      yield* move(5,q,10,off-a,0,w-2);
      yield* move(6,q,10,off-a,0,w+5);
      yield* move(6,q,75,off-a,0,w+5);
    }
    throw new Stop('placement budget exceeded');
  }
  if(task==='marker'){
    const [cup]=yield* see(0,'cup');
    yield* nested('insert',insert('pen',cup,0,34,8,9,214,114,[[1,2,3,4],5,6,7,8]));
  }else if(task==='pods'){
    const [p,,a]=yield* see(0,'case');
    for(const [k,s] of [['L',-15],['R',15]]){
      if(guard){
        let [x]=yield* see(1,k);
        const d=sub(x,p);
        if(Math.hypot(...d)<91){
          table.slides.push(k);
          const angle=Math.atan2(d[1],d[0]);
          yield* move(2,x,137,angle+Q,0,.2);
          yield* move(2,x,18.5,angle+Q,0,.2);
          x=add(x,rot(angle,24));
          yield* move(2,x,18.5,angle+Q,0,.2);
          yield* move(2,x,137,angle+Q,0,.2);
        }
      }
      const goal=add(p,rot(a,s));
      const i=guard?3:1;
      yield* nested('insert',insert(k,goal,a,0,7,8,138,40.5,[[i,i,i,i],i+1,i+1,i+2,i+2]));
      const [pos,z]=yield* see(i+3,k);
      if(dist(pos,goal)>4||Math.abs(z-34)>2)throw new Stop('earbud not seated: '+k);
    }
    for(const [y,z] of [[45,106],[44,69],[-3,69],[-3,54],[-3,110]])yield* move(guard?7:5,add(p,rot(a,0,y)),z,a,0,.2);
  }
  yield* move(task==='pods'?(guard?8:6):9,[175,154],190,0,0,18);
}

export function* episode(table,last,tr=(en)=>en){
  try{yield* nested('play',play(table))}catch(e){
    if(!(e instanceof Stop))throw e;
    table.error=e.message;
  }
  // Allow the world to settle for 480 ms even when a grasp failed.
  for(let i=0;i<120;i++){
    invoke('table.step',()=>table.step(2));
    if(i<119)yield {line:last,value:table.error||tr('Settling…','等待物体静止…')};
  }
  const result=invoke('table.judge',()=>table.judge());
  yield {line:last,value:result.ok?tr('Pass','通过'):result.fail[0],end:true,final:true};
}
