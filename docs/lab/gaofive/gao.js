// Independent execution of Yipeng Gao's published V1.2 procedure. The planner
// receives a task ID, a camera and a command sink. It cannot query the scene.
import {invoke,nested} from '../calls.js';
import {home} from './world.js';
import {sensor,calibrate,correct,vivid,blobs,rectangle,area,ink} from './vision.js';

const degrees=a=>(a*180/Math.PI).toFixed(1)+'°';
const fmt=values=>values.map(v=>v.toFixed(1)).join(', ');
const offsets=[[17,9],[-17,11],[-17,-14],[-17,-14]];

function* locate(cv,frame,task,id,offset,mark){
  const mask=invoke('vivid',()=>vivid(cv,frame));
  yield mark('mask',mask.reduce((s,v)=>s+(v!==0),0)+' px');
  const parts=invoke('blobs',()=>blobs(cv,mask,task==='cube'));
  yield mark('blobs',parts.length);
  for(const contour of parts){
    if(task==='marker'){
      const size=invoke('contourArea',()=>area(cv,contour));
      yield mark('stripe',size.toFixed(1)+' px²');
      if(size<200)continue;
    }
    const box=invoke('minAreaRect',()=>rectangle(cv,contour));
    let {x,y,a,c,s}=box;
    yield mark('box',fmt([x,y])+' px · '+degrees(a));
    if(task==='jepa'){
      const has=(u,v)=>invoke('ink',()=>ink(mask,box,u,v));
      const letter=!has(-17,18)?0:has(17,-12)?3:has(0,-22)?1:2;
      yield mark('classify','JEPA'[letter]+' = '+'JEPA'[id]+'  '+(letter===id));
      if(letter!==id)continue;
    }else if(task==='marker'){
      const right=x>300;
      yield mark('side',(right?'R':'L')+' · '+(right===!!id));
      if(right!==!!id)continue;
    }else if(task==='tracking'){
      const skip=x>210&&y>244;
      yield mark('row',skip);
      if(skip)continue;
      if(y<32){
        let h=-Infinity;
        for(let i=0;i<contour.length;i+=2)
          h=Math.max(h,(contour[i]-x)*s+(contour[i+1]-y)*c);
        x+=(h-27)*s;y+=(h-27)*c;
        yield mark('clip',fmt([x,y])+' px');
      }
    }
    const [u,v]=offset;
    const point=[x-300+u*c-v*s,200-y+u*s+v*c,a];
    yield mark('point',fmt(point.slice(0,2))+' mm · '+degrees(a));
    return point;
  }
  throw Error('Object missing');
}

function* play(task,cv,see,send,mark){
  const q=home();
  let t=0,frame=yield* nested('camera',see());
  function* segment(arm,n,changes){
    const start=q[arm],end=start.slice(),side=arm?'R':'L';
    for(const [key,value] of Object.entries(changes))end['xyzabcf'.indexOf(key)]=value;
    yield mark('goal',side+' · '+n+' × 20 ms · '+fmt(end.slice(0,3)));
    for(let k=1;k<=n;k++){
      const u=k/n;
      q[arm]=start.map((v,j)=>v+(end[j]-v)*(3-2*u)*u*u);
      const p=q[arm];
      yield mark('blend',side+' '+k+'/'+n+' · '+fmt(p.slice(0,3))+' · '+p[6].toFixed(1));
      invoke('send',()=>send(q));
      t++;
      yield mark('step','#'+t+' · '+(t/50).toFixed(2)+' s',true);
    }
  }
  const move=(arm,n,changes={})=>nested('go',segment(arm,n,changes));
  const find=(id,u=0,v=0)=>nested('find',locate(cv,frame,task,id,[u,v],mark));
  function* grasp(arm,[x,y,a],h,open,closed){
    yield mark('grasp',(arm?'R':'L')+' · '+fmt([x,y,h])+' · '+degrees(a));
    yield* move(arm,23,{x,y,a,f:open});
    yield* move(arm,19,{z:h});
    yield* move(arm,9,{f:closed});
  }
  const pick=(...args)=>nested('pick',grasp(...args));
  function* release(arm,x,y,z,f){
    yield mark('place',(arm?'R':'L')+' · '+fmt([x,y,z])+' mm');
    yield* move(arm,25,{x,y,a:0});
    yield* move(arm,18,{z});
    yield* move(arm,9,{f});
    yield* move(arm,18,{z:165});
  }
  function* letter(id){
    const arm=id>>1,[u,v]=offsets[id];
    yield mark('letter','JEPA'[id]+' · '+(arm?'R':'L'));
    const target=yield* find(id,u,v);
    yield* pick(arm,target,7,10,3);
    yield* move(arm,16,{z:96});
    yield* nested('place',release(arm,-135+90*id+u,-95+v,8,10));
  }
  if(task==='jepa'){
    for(let id=0;id<4;id++){
      yield* nested('letter',letter(id));
      if(id===1)yield* move(0,18,{x:-275,y:-85});
    }
  }else if(task==='tracking'){
    while(t<930){
      frame=yield* nested('camera',see());
      const [,y]=yield* find(0);
      yield mark('displaced',y.toFixed(1)+' > −70 · '+(y>-70));
      if(y>-70){
        yield* move(0,21);
        frame=yield* nested('camera',see());
        yield* nested('letter',letter(0));
        yield* move(0,16,{x:-275,y:-85});
      }else yield* move(0,9);
    }
  }else if(task==='marker'){
    for(let arm=0;arm<2;arm++){
      const p=yield* find(arm,0,24);
      yield* pick(arm,p,8,16,6);
      yield* move(arm,22,{z:182});
      yield* move(arm,27,{a:0,b:Math.PI/2});
      yield* move(arm,22,{x:34*arm-17,y:40});
      yield* move(arm,20,{z:98});
      yield* move(arm,10,{f:13});
      yield* move(arm,19,{z:199});
      yield* move(arm,20,{x:500*arm-250});
    }
  }else if(task==='airpods'){
    const p=yield* find(5,0,11);
    yield* pick(1,p,8,17,8);
    yield* move(1,22,{z:162});
    yield* move(1,24,{a:0,b:Math.PI/2});
    yield* nested('place',release(1,80,0,55,17));
    yield* move(1,18,{x:245});
    yield* move(0,27,{x:80,y:58,f:10});
    yield* move(0,16,{z:88});
    yield* move(0,20,{y:-8});
    yield* move(0,18,{z:55});
    yield* move(0,16,{z:153});
  }else if(task==='cube'){
    const [x,y,a]=yield* find(4);
    yield* pick(0,[x-11*Math.cos(a),y-11*Math.sin(a),a+Math.PI/2],30,39,27);
    yield* move(0,24,{x:-11,y:0,z:132,a:Math.PI/2});
    yield* move(1,23,{x:21,y:0,a:Math.PI/2,f:39});
    yield* move(1,10,{z:132});
    yield* move(1,10,{f:27});
    yield* move(1,38,{c:-Math.PI/2});
    yield* move(1,10,{f:40});
    yield* move(1,21,{x:215});
    yield* move(0,22,{z:30});
    yield* move(0,10,{f:40});
    yield* move(0,20,{z:165});
  }
}

export function* evaluate(world,mark){
  const {task,cv}=world;
  function* see(){
    const raw=invoke('rgb',()=>sensor(world));
    world.reads++;world.at=world.clock;world.pixels=raw;world.corrected=false;
    yield mark('see','#'+world.reads+' · '+(world.clock/50).toFixed(2)+' s');
    if(!world.calibration){
      const cal=world.calibration=invoke('calibrate',()=>calibrate(raw));
      yield mark('calibrate',fmt([cal.dx,cal.dy])+' px');
    }
    const frame=world.pixels=invoke('correct',()=>correct(cv,raw,world.calibration));
    world.corrected=true;
    yield mark('correct','600 × 400 · RGB');
    return frame;
  }
  const send=q=>world.send(q);
  yield* nested('play',play(task,cv,see,send,mark));
  for(let i=1;i<=30;i++){
    invoke('send',()=>send(null));
    yield mark('settle',i+' / 30',i%5!==0);
    if(i%5===0){
      const c=invoke('score',()=>world.score());
      world.checks.push(c);
      yield mark('check',i/5+'/6 · '+c.mm.toFixed(2)+' mm · '+c.deg.toFixed(2)+'° · '+c.ok,true);
    }
  }
  const r=invoke('finish',()=>world.finish());
  yield mark('result',r.ok+' · '+r.mm.toFixed(2)+' mm · '+r.deg.toFixed(2)+'°',true,true);
}
