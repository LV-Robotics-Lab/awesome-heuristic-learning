// Observation side. Coordinates are millimetres in the plane of a painted
// feature. No world, target, object state or disturbance flag enters here.
import {invoke,nested} from '../calls.js';
const {sin,cos,atan2,PI}=Math;
export const rotate=([x,y],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)];
export const plus=([x,y],[u,v])=>[x+u,y+v];
export const minus=([x,y],[u,v])=>[x-u,y-v];
export const mean=pts=>{
  let x=0,y=0;
  for(const p of pts){x+=p[0];y+=p[1]}
  return [x/pts.length,y/pts.length];
};
const codes=['J','E','P','A','rail','bud','face'];
const {abs,hypot}=Math;
const W=2048,H=1152;
function color(i,r,g,b){
  switch(i){
    case 0:return r<70&&g>106&&b>180;
    case 1:return r<60&&g>145&&b>92&&b<135;
    case 2:return r>175&&g<78&&b<80;
    case 3:return r>202&&g>166&&b<54;
    case 4:return r>165&&g<78&&b>145;
    case 5:return r<59&&g>160&&b<92;
    case 6:return r>177||g>159||b>188;
  }
}
function coarse(rgb,i){
  let left=W,right=0,top=H,bottom=0,n=0;
  for(let y=0;y<H;y+=5)for(let x=0;x<W;x+=5){
    const k=(W*y+x)*3;
    if(!color(i,rgb[k],rgb[k+1],rgb[k+2]))continue;
    if(x<left)left=x;if(x>right)right=x;
    if(y<top)top=y;bottom=y;n++;
  }
  return {n,l:Math.max(0,left-10),r:Math.min(W,right+11),t:Math.max(0,top-10),b:Math.min(H,bottom+11)};
}
function project(rgb,i,{l,t,r,b},z){
  const pts=[],scale=(710-z)/1500;
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
    const k=(W*y+x)*3;
    if(color(i,rgb[k],rgb[k+1],rgb[k+2]))pts.push([(x+.5-W/2)*scale,(H/2-y-.5)*scale-55]);
  }
  return pts;
}
function* points(rgb,i,z,mark,label=codes[i]){
  const crop=invoke('coarse',()=>coarse(rgb,i));
  yield mark('coarse',label+' · '+crop.n+' ≥ 3 · '+(crop.n>=3));
  if(crop.n<3)throw Error('missing RGB');
  const pts=invoke('project',()=>project(rgb,i,crop,z));
  yield mark('project',pts.length+' px · z '+z+' mm');
  return pts;
}
function moment(pts,c,n){
  let xr=0,yr=0;
  for(const p of pts){
    const x=p[0]-c[0],y=p[1]-c[1],a=x*x-y*y,b=2*x*y;
    if(n===2){xr+=a;yr+=b}
    else if(n===3){xr+=a*x-b*y;yr+=a*y+b*x}
    else{xr+=a*a-b*b;yr+=2*a*b}
  }
  return [xr/pts.length,yr/pts.length];
}
function ratioPhase([x,y],[u,v]){return atan2(y*u-x*v,x*u+y*v)}
const offsets=[[4.448,-1.74],[-3.566,0],[-3.169,6.115],[0,1.183]];
const second=[[-241.29,61.79],[-232.91,0],[-89.87,142.18],[-130.57,0]];
const third=[[690,-2718],[-2068,0],[4002,2296],[0,-575]];
export const xy=p=>p.map(x=>x.toFixed(2)).join(', ');
export function* letter(rgb,j,mark){
  const pts=yield* nested('points',points(rgb,j,22,mark));
  const c=invoke('centroid',()=>mean(pts));
  let angle=invoke('axis',()=>ratioPhase(moment(pts,c,2),second[j])*.5);
  const [x,y]=invoke('third_moment',()=>rotate(moment(pts,c,3),-3*angle));
  const [u,v]=third[j],flip=x*u+y*v<0;
  if(flip)angle+=PI;
  const p=minus(c,rotate(offsets[j],angle));
  angle=(angle+PI)%(2*PI)-PI;
  yield mark('letter',codes[j]+' · '+xy(p)+' mm · '+angle.toFixed(4)+' rad · '+flip);
  return {p,angle};
}
function rail(pts,offset){
  const angle=ratioPhase(moment(pts,mean(pts),2),[1,0])/2;
  let left=Infinity,right=-Infinity,sum=0;
  for(const p of pts){
    const [x,y]=rotate(p,-angle);
    left=Math.min(left,x);right=Math.max(right,x);sum+=y;
  }
  const p=rotate([(left+right)*.5,sum/pts.length-offset],angle);
  return {p,angle};
}
export function* scan(task,rgb,mark){
  const mask=(i,z)=>nested('points',points(rgb,i,z,mark,({2:'red',3:'yellow',5:'green'})[i]));
  if(task==='cube'){
    const pts=yield* mask(6,60),p=mean(pts);
    const [x,y]=invoke('fourth_moment',()=>moment(pts,p,4));
    const angle=atan2(-y,-x)*.25;
    yield mark('cube',xy(p)+' mm · '+angle.toFixed(4)+' rad');
    return {items:[{p,angle}]};
  }
  const [height,offset]=({jepa:[0,40],marker:[54,-16],buds:[24,-13]})[task];
  const stripe=yield* mask(4,height);
  const goal=invoke('rail',()=>rail(stripe,offset)),items=[];
  yield mark('rail',xy(goal.p)+' mm · '+goal.angle.toFixed(4)+' rad');
  if(task==='jepa'){
    for(let j=0;j<4;j++)items.push(yield* nested('letter',letter(rgb,j,mark)));
  }else{
    const z=task==='marker'?144:42;
    const yellow=yield* mask(3,z);
    for(const i of task==='marker'?[2]:[2,5]){
      const c=mean(yield* mask(i,z));
      const cap=yellow.filter(q=>hypot(q[0]-c[0],q[1]-c[1])<15);
      yield mark('cap',cap.length+' px · '+Boolean(cap.length));
      if(!cap.length)throw Error('cap');
      const edge=mean(cap),[x,y]=minus(edge,c);
      const item={p:mean([edge,c]),angle:atan2(y,x)};
      items.push(item);
      yield mark('item',xy(item.p)+' mm · '+item.angle.toFixed(4)+' rad');
    }
  }
  return {goal,items};
}
export function present(rgb,id){
  let votes=0;
  for(let n=-8;n<=8;n++){
    const offset=n/8*(id?11:26)-64;
    const y=Math.trunc(72-122*(-.888*offset-46.46)/(89.688-.46*offset));
    for(let x=94;x<98;x++){
      const k=3*(192*y+x),r=rgb[k],g=rgb[k+1],b=rgb[k+2];
      const hit=[b>1.3*g&&g>1.6*r,g>1.25*b&&b>1.6*r,r>2*g&&r>2*b,r>1.12*g&&g>2*b][id];
      if(hit)votes++;
    }
  }
  return {votes,ok:votes/68>.85};
}
