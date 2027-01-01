import {Quaternion,Vector3} from '../vendor/three.module.min.js';

// Project the two actual collision shapes onto the plane containing MuJoCo's
// nearest-point normal. A head-on view alone hides the frame's finite depth.
const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const corners=(h,q,p)=>{
  const result=[];
  for(let i=0;i<8;i++)result.push(vec(...h.map((x,j)=>i&(1<<j)?x:-x)).applyQuaternion(q).add(p));
  return result;
};
function aircraft(shape,r){
  const q=new Quaternion().fromArray(r.q),p=vec().fromArray(r.p);
  if(r.pair[0]==='chassis')return corners(shape.body,q,p);
  const motor=shape.rotors[+r.pair[0].slice(4)],points=[];
  const [radius,half,y]=shape.disc;
  for(let k=0;k<384;k++){
    const a=k*Math.PI/192;
    for(const h of [-half,half])
      points.push(vec(motor.x+radius*Math.cos(a),y+h,motor.z+radius*Math.sin(a)).applyQuaternion(q).add(p));
  }
  return points;
}
function polygon(points){
  const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const chain=list=>{
    const selected=[];
    for(const p of list){
      while(selected.length>1&&cross(selected.at(-2),selected.at(-1),p)<=0)selected.pop();
      selected.push(p);
    }
    selected.pop();return selected;
  };
  return chain(sorted).concat(chain(sorted.reverse()));
}
export function drawLens(canvas,shape,r){
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio||1);
  if(!r?.segment||w<1||h<1)return;
  const a=vec().fromArray(r.segment),b=vec().fromArray(r.segment,3);
  const up=a.clone().sub(b).normalize().multiplyScalar(r.mm<0?-1:1),mid=a.clone().lerp(b,.5);
  const part=shape.gates.flatMap(g=>g.parts).find(p=>p.name===r.pair[1]);
  const q=new Quaternion().fromArray(part.q),gateCtr=vec().fromArray(part.p);
  const axis=vec(0,0,1).applyQuaternion(q);
  if(Math.abs(axis.dot(up))>.93)axis.set(0,1,0).applyQuaternion(q);
  axis.addScaledVector(up,-axis.dot(up)).normalize();
  const scale=h/Math.max(.023,Math.abs(r.mm)*.0038);
  const project=p=>{
    const local=p.clone().sub(mid);
    return [w*.5+local.dot(axis)*scale,h*.5-local.dot(up)*scale];
  };
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const ctx=canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const fill=(arr,color,edge)=>{
    ctx.beginPath();
    for(const [x,y] of polygon(arr.map(project)))ctx.lineTo(x,y);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle=edge;ctx.stroke();
  };
  ctx.fillStyle='#0c1b22';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#273b43';ctx.lineWidth=1;
  const grid=scale*.005;
  ctx.beginPath();
  for(let x=w/2%grid;x<w;x+=grid){ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let y=h/2%grid;y<h;y+=grid){ctx.moveTo(0,y);ctx.lineTo(w,y)}
  ctx.stroke();
  fill(aircraft(shape,r).concat(a),'#236359','#67e6bf');
  fill(corners(part.size.map(x=>x/2),q,gateCtr).concat(b),'#825228','#ffb35e');
  const color=r.mm<0?'#ff674c':'#ffffff';
  const pts=[project(a),project(b)];
  ctx.beginPath();ctx.moveTo(...pts[0]);ctx.lineTo(...pts[1]);ctx.lineWidth=1.7;ctx.strokeStyle=color;ctx.stroke();
  ctx.fillStyle=color;
  for(const pt of pts){ctx.beginPath();ctx.arc(...pt,2.35,0,Math.PI*2);ctx.fill()}
  if(r.mm<0){
    ctx.beginPath();ctx.arc(w/2,h/2,10,0,Math.PI*2);ctx.stroke();
  }
  ctx.lineWidth=1.7;ctx.strokeStyle='#d6f5ef';ctx.fillStyle='#e3f7ff';
  ctx.beginPath();ctx.moveTo(9,h-8);ctx.lineTo(9+grid,h-8);ctx.stroke();
  ctx.font='10px system-ui';ctx.fillText('5 mm',7,h-13);
}
