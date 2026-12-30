// First-approach behavior of Zenghao Tang's 4,868-byte Python policy.
// The input experiment follows YQ's paired probe (see LICENSE-Jiaren.txt).
// Both cameras and qpos are synthetic. No contact dynamics are assumed.
import {invoke,nested} from '../calls.js';
import {verified} from '../upstream.js';
import {hashes} from './manifest.js';

const key={jepa:'letters',tracking:'push',airpods:'bud',marker:'marker',cube:'cube'};
const {sin,cos,atan2,acos,hypot,abs,PI}=Math,H=PI/2;
const W=320,N=240;
const plus=([x,y],[u,v])=>[x+u,y+v],minus=([x,y],[u,v])=>[x-u,y-v];
const spin=([x,y],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)];
const mid=points=>{
  let x=0,y=0;for(const [u,v] of points){x+=u;y+=v}
  return points.length?[x/points.length,y/points.length]:[0,0];
};
const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
const xy=p=>p.map(n=>n.toFixed(2)).join(', ');
const round=x=>abs(x%1)===.5?2*Math.round(x/2):Math.round(x);

export async function pairs(read,task){
  const raw=await verified(await read('pairs.json'),hashes.pairs);
  return JSON.parse(new TextDecoder().decode(raw))[key[task]];
}
export function fixture(task,shift=[0,0],fresh=false){
  const pieces=[],blue=[45,80,240],red=[235,48,25],green=[28,201,78];
  function add(x,y,w,d,h,color,moves=true){
    if(moves){x+=shift[0];y+=shift[1]}
    pieces.push({x,y,w,d,h,color});
  }
  if(task==='jepa'||task==='tracking'){
    for(const [i,c] of [blue,green,red,[241,195,30]].entries()){
      const x=-149+i*100;
      add(x,83,10,31,24,c);add(x-13,60,21,8,24,c);
      if(fresh)break;
    }
  }else if(task==='cube'){
    add(-31,4,28,18,57,blue);add(-31,31,28,9,57,red);
  }else if(task==='marker'){
    add(-104,28,8,46,13,[21,21,21]);add(-104,-49,7,7,13,[25,25,25]);
    add(115,95,24,28,56,green,false);
  }else{
    add(105,-30,29,17,12,[120,120,150]);add(105,6,29,10,26,[55,55,55]);
    add(-106,0,8,18,15,[246,246,246],false);
  }
  return pieces;
}
function image(pieces){
  const rgb=new Uint8Array(W*N*3).fill(170);
  for(const {x,y,w,d,h,color} of pieces){
    for(let j=0;j<N;j++){
      const v=119.5-j,range=(780-h)/(330-.04*v);
      if(abs(v*range-.04*h-y)>=d)continue;
      for(let i=0;i<W;i++)if(abs((i-159.5)*range-x)<w)rgb.set(color,3*(j*W+i));
    }
  }
  return rgb;
}
function mask(rgb,accept,h){
  const selected=[];
  // Match the transposed (x,y) traversal of the published head camera.
  for(let i=0;i<W;i++)for(let j=0;j<N;j++){
    const k=3*(j*W+i);
    if(accept(rgb[k],rgb[k+1],rgb[k+2])){
      const v=119.5-j,range=(780-h)/(330-.04*v);
      selected.push([(i-159.5)*range,v*range-.04*h]);
    }
  }
  return selected;
}
function letter(points,id){
  const center=mid(points);
  let real=0,imag=0,sx=0,sy=0;
  for(const q of points){
    const [x,y]=minus(q,center),u=x*x-y*y,v=2*x*y;
    real+=u*u-v*v;imag+=2*u*v;
    const r=x*x+y*y;sx+=x*r;sy+=y*r;
  }
  const [fx,fy]=spin([-real,-imag],-[1.25,0,.855,0][id]);
  const [kx,ky]=[[sy,-sx],[sx,sy],[-sy,sx],[-sy,sx]][id];
  const axis=atan2(fy,fx)/4;
  const yaw=axis+H*round((atan2(ky,kx)-axis)/H);
  const p=minus(center,spin([[5,-10],[-5,0],[-4,7.5],[0,0]][id],yaw));
  return {p,yaw};
}
function axis(points){
  const c=mid(points);let u=0,v=0;
  for(const a of points){
    const [x,y]=minus(a,c);
    u+=x*x-y*y;v+=2*x*y;
  }
  return atan2(v,u)/2;
}

// Basis from the source FK. The renderer uses these same link endpoints.
export function armPose(q,arm){
  const [b,u,e,w,a,r,g]=q.slice(arm*8,arm*8+7),k=1-2*arm,t=u+e+w;
  const inWorld=([x,y,z])=>[k*(cos(b)*x-sin(b)*y),k*(sin(b)*x+cos(b)*y),z];
  const point=(x,y,z)=>{const p=inWorld([x,y,z]);p[0]-=285*k;return p};
  const dx=285*(cos(u)+cos(u+e)),dz=285*(sin(u)+sin(u+e));
  const ax=sin(t)*cos(r)-cos(t)*sin(a)*sin(r),ay=cos(a)*sin(r);
  const az=-cos(t)*cos(r)-sin(t)*sin(a)*sin(r);
  return {base:point(0,0,165),elbow:point(285*cos(u),0,165+285*sin(u)),
    wrist:point(dx,0,165+dz),tip:point(dx+140*ax,140*ay,165+dz+140*az),
    direction:inWorld([ax,ay,az]),across:inWorld([cos(a)*cos(t),sin(a),cos(a)*sin(t)]),gap:g*1000};
}
const limits=[.074,.06,.075,.094,.138,.097,.0045,.0045];
function solve(q,arm,[x,y],height,yaw,gap,tilt){
  const sign=1-2*arm,X=285+sign*x,Y=sign*y,Z=height-25;
  const az=atan2(Y,X),radius=hypot(X,Y),half=acos(Math.min(1,hypot(radius,Z)/570));
  const shoulder=half+atan2(Z,radius),v=q.slice();
  v.set([az,shoulder,-2*half,2*half-shoulder+tilt,yaw-az,0,gap*.001,gap*.001],8*arm);
  return v;
}
function* target(mem,mark,arm,p,h=0,a=0,g=0,n=0,tilt=0){
  const q=mem.last,side=arm?'R':'L';
  let v;
  if(!p){
    v=q.slice();v.set(mem.home.slice(8*arm,8*arm+8),8*arm);
    yield mark('home',side);
  }else{
    v=invoke('IK',()=>solve(q,arm,p,h,a,g,tilt));
    yield mark('ik',side+' · '+xy([...p,h])+' mm');
    const end=invoke('fk',()=>armPose(v,arm).tip);
    const k=1-2*arm;
    const error=hypot((end[0]-p[0])*k-140*sin(tilt),end[1]-p[1])+abs(end[2]-h-140*(1-cos(tilt)));
    yield mark('reach',error.toFixed(4)+' mm · '+(error<=.1));
    if(error>.1)return;
  }
  const steps=Math.max(n,Math.floor(Math.max(...q.map((value,i)=>abs(v[i]-value)/limits[i%8])))+5);
  for(let i=1;i<steps;i++){
    const f=i/(steps-1),blend=f*f*(3-2*f);
    mem.queue.push(q.map((x,j)=>x+(v[j]-x)*blend));
  }
  mem.queue.push(v);mem.last=v;
  mem.state.left=mem.queue.length;
  yield mark('queue','+'+steps+' · '+mem.queue.length);
}

function* plan(task,head,mem,mark){
  const move=(...args)=>nested('M',target(mem,mark,...args));
  const planes=(accept,h)=>invoke('Z',()=>mask(head,accept,h));
  const blue=(r,g,b)=>b>215&&r<90,red=(r,g)=>r>207&&g<105;
  if(task==='jepa'||task==='tracking'){
    const tracking=task==='tracking';
    const masks=[blue,(r,g)=>g>168&&r<80,red,(r,g,b)=>r>203&&g>145&&b<88];
    const poses=[];
    for(let i=0;i<(tracking?1:4);i++){
      const points=planes(masks[i],24);
      yield mark('mask','JEPA'[i]+' · '+points.length+' px');
      const item=invoke('moments',()=>letter(points,i));
      poses.push(item);
      yield mark('moments',xy(item.p)+' mm · '+item.yaw.toFixed(3)+' rad');
    }
    let order=[0];
    if(!tracking){
      order=[0,1,2,3].sort((a,b)=>poses[a].p[0]-poses[b].p[0]).slice(0,2).sort((a,b)=>a-b);
      yield mark('order',order.map(i=>'JEPA'[i]).join(' → '));
      yield* move(1,[300,-180],170,PI,34);
    }
    for(const id of order){
      const {p,yaw}=poses[id],dest=[id*100-150,-155];
      if(distance(p,dest)<=12&&abs(yaw)<=.16)continue;
      const d=[[0,-12],[-6,0],[0,13],[0,-10]][id];
      const grip=plus(p,spin(d,yaw)),goal=plus(dest,d);
      const z=id===1?H:0,w=id===1?34:27,a=yaw+z;
      yield* move(0,grip,136,a,w+11);
      const prior=mem.queue.length;
      yield* move(0,grip,13,a,w+11);
      const next=mem.queue.length;
      for(const args of [[grip,13,a,w-3],[grip,116,a,w-3],[goal,116,z,w-3],
        [goal,14,z,w-3],[goal,14,z,w+11],[goal,136,z,w+11]])yield* move(0,...args);
      if(tracking){
        mem.watch=[mem.queue.length-next,mem.queue.length-prior+1];
        mem.centroid=[165,121];
        yield mark('window',mem.watch.join(' … '));
      }
    }
    if(!tracking)yield* move(0,[-300,-180],170,0,34);
  }else if(task==='cube'){
    const b=planes(blue,57),r=planes(red,57);
    yield mark('mask',b.length+' + '+r.length+' px');
    const [x,y]=mid(b),[u,v]=mid(r),p=[(2*x+u)/3,(2*y+v)/3],a=atan2(v-y,u-x)+H;
    yield mark('cube',xy(p)+' mm · '+a.toFixed(3)+' rad');
    for(const args of [[p,140,a,40],[p,29,a,40],[p,29,a,25],[p,184,a,25],[[0,0],184,H,25]])yield* move(0,...args);
    yield* move(1,[185,0],175,-H,39);
    for(const [x,yaw,g,n] of [[210,-H,39,0],[159,-H,39,15],[159,-H,26,0],[159,.018,26,25],[159,.018,40,0],[210,.018,40,15]])
      yield* move(1,[x,0],44,yaw,g,n,H);
    yield* move(1,[185,0],175,0,40);yield* move(1);
    for(const [h,g] of [[184,25],[30,25],[30,42],[140,42]])yield* move(0,[-100,15],h,H,g);
  }else if(task==='marker'){
    const points=planes(r=>r<70,13).filter(([x,y])=>abs(x+90)<125&&abs(y-15)<180);
    yield mark('mask',points.length+' px');
    const c=mid(points),p=mid(points.filter(z=>distance(z,c)<45));
    const [u,v]=minus(mid(points.filter(z=>distance(z,p)>60)),p),yaw=atan2(u,-v);
    const cup=minus(mid(planes((r,g)=>g>r+30,56)),[5,0]);
    yield mark('marker',xy(p)+' · '+yaw.toFixed(3)+' rad · '+xy(cup));
    yield* move(0,p,118,yaw,25);
  }else{
    const lid=planes((r,g,b)=>b<107,26).filter(([x,y])=>abs(x-104)<100&&abs(y)<154);
    yield mark('mask',lid.length+' px');
    const center=mid(lid);
    let yaw=axis(lid),normal=[-sin(yaw),cos(yaw)];
    const base=planes((r,g,b)=>r>103&&r<138&&b>133&&b<177,12).filter(q=>distance(q,center)<64);
    const d=minus(center,mid(base));
    if(d[0]*normal[0]+d[1]*normal[1]<0){
      normal=normal.map(x=>-x);yaw+=yaw<0?PI:-PI;
    }
    const p=minus(center,normal.map(x=>x*25));
    const bud=planes(r=>r>216,15).filter(([x,y])=>abs(x+103)<97&&abs(y)<150);
    yield mark('bud',xy(p)+' · '+yaw.toFixed(3)+' rad · '+xy(mid(bud)));
    yield* move(1,p,148,yaw,40);
  }
}

function* approach(s,mark,delta){
  const {task,origin}=s,tracked=task==='tracking';
  const arm=task==='airpods'?1:0;
  const threshold={jepa:13,tracking:13,marker:118,cube:29,airpods:148}[task];
  let mem;
  function* observe(retry){
    const shift=tracked&&!retry?origin:plus(origin,delta);
    s.pieces=fixture(task,shift,retry);s.revision++;
    s.left=0;s.wrist=null;s.head=invoke('render',()=>image(s.pieces));s.reads++;s.plan=true;
    yield mark('head',s.name+' · 320 × 240 · '+s.reads);
    mem={state:s,home:s.q,last:s.q,queue:[]};
    yield* nested('act',plan(task,s.head,mem,mark));
  }
  function step(){
    s.q=mem.queue.shift();s.tip=null;s.clock++;s.revision++;s.plan=false;
    s.left=mem.queue.length;
  }
  yield* nested('observe',observe(false));
  if(tracked){
    const wrist=new Uint8Array(W*N*3).fill(170);
    let lost=false;
    while(mem.queue.length){
      const [lo,hi]=mem.watch;
      if(!lost&&mem.queue.length>=lo&&mem.queue.length<=hi){
        const pixels=[];
        for(let j=0;j<N;j++)for(let i=0;i<W;i++){
          const k=3*(j*W+i);
          if(wrist[k+2]>215&&wrist[k]<90)pixels.push([i,j]);
        }
        s.wrist=wrist;s.plan=true;
        const c=pixels.length>1300?mid(pixels):[0,0];
        lost=distance(c,mem.centroid)>31;mem.centroid=c;
        yield mark('wrist',pixels.length+' px · '+lost);
        if(lost){
          mem.queue.length=0;s.left=0;mem.last=s.q;s.cancelled=true;
          yield mark('cancel',s.clock+' · 0');
          yield* nested('M',target(mem,mark,0));
        }
      }
      invoke('dequeue',step);
      yield mark('next','#'+s.clock+' · '+s.left,true);
    }
    if(!lost)throw Error('Wrist loss did not trigger reset');
    yield* nested('observe',observe(true));
  }
  while(mem.queue.length){
    invoke('dequeue',step);
    yield mark('next','#'+s.clock+' · '+s.left);
    const tip=invoke('fk',()=>armPose(s.q,arm).tip);
    s.tip=tip;
    const reached=abs(tip[2]-threshold)<1e-7;
    yield mark('approach',xy(tip)+' mm · '+reached,true);
    if(reached)return tip.slice(0,2);
  }
  throw Error('Approach absent');
}
export function resetProbe(s){
  Object.assign(s,{clock:0,q:new Float64Array(16),name:'A',head:null,wrist:null,plan:true,
    reads:0,cancelled:false,pieces:fixture(s.task,s.origin),tip:null,points:[],left:0,result:null});
  s.revision=(s.revision||0)+1;
  return s;
}
export function probe(task,[seed,origin,delta]){
  return resetProbe({task,seed,origin,delta});
}
export function* paired(s,mark){
  for(const [name,delta] of [['A',[0,0]],['B',s.delta]]){
    s.name=name;s.q=new Float64Array(16);s.tip=null;s.wrist=null;s.cancelled=false;s.plan=true;
    const p=yield* nested('rgb_probe',approach(s,mark,delta));
    s.points.push(p);
    yield mark('point',name+' · '+xy(p)+' mm',true);
  }
  const motion=minus(s.points[1],s.points[0]),mm=distance(motion,s.delta);
  s.result={ok:mm<=2.5,mm,motion};
  yield mark('residual',mm.toFixed(4)+' ≤ 2.5 mm · '+s.result.ok,true,true);
}
