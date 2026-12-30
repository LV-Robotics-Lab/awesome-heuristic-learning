// Schematic links drawn from FK at each real joint command. The probe has no
// masses, joint limits, contact solver, robot mesh or scored object motion.
import {armPose} from './tang.js';

const rgb=a=>[...a.map(x=>x/255),1];
const steel=rgb([138,160,180]),ink=rgb([26,40,61]),shell=rgb([230,236,240]);
const identity=[1,0,0,0,1,0,0,0,1],hide=[0,0,-1500];
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=v=>{const n=Math.hypot(...v);return v.map(a=>a/n)};
const shift=(p,v,s)=>p.map((x,j)=>x+s*v[j]);
const midpoint=(a,b)=>a.map((x,i)=>(x+b[i])/2);
const basis=(x,y,z)=>[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]];
function span(a,b){
  const z=unit(b.map((x,j)=>x-a[j])),x=unit(cross(Math.abs(z[2])>.96?[0,1,0]:[0,0,1],z));
  return basis(x,cross(z,x),z);
}

export function rig(s){
  const shapes=[],moves=[];
  function add(type,size,color,body='part'){
    const i=shapes.length;
    shapes.push({i,type,size:size.map(x=>x*.001),color,body});
    return (point,R=identity)=>{
      for(let j=0;j<3;j++)pos[3*i+j]=point[j]*.001;
      rot.set(R,9*i);
    };
  }
  const table=add(6,[730,580,16],rgb([189,202,209]),'world');
  moves.push(()=>table([0,0,-16]));
  s.pieces.forEach(({w,d,h,color},i)=>{
    const part=add(6,[w,d,h/2],rgb(color));
    moves.push(()=>{const p=s.pieces[i];part(p?[p.x,p.y,p.h/2]:hide)});
  });
  // Both zero-angle arms would occupy the same straight line. Show only
  // the limb whose endpoint YQ measures. Keep all 16 state coordinates.
  {
    const arm=s.task==='airpods'?1:0;
    const accent=rgb(arm?[246,113,54]:[34,157,149]);
    const base=add(5,[48,7],ink),column=add(5,[31,68],steel),pad=add(5,[35,5],accent);
    const joints=[add(2,[28],ink),add(2,[25],accent),add(2,[22],ink)];
    const links=[add(5,[18,142.5],shell),add(5,[15,142.5],shell),add(5,[12,44],steel)];
    const beam=add(6,[56,10,9],ink),badge=add(6,[29,11,3],accent);
    const fingers=[-1,1].map(side=>[side,add(6,[4,7,22],steel),add(6,[4.5,7.5,7],ink)]);
    moves.push(()=>{
      const {base:b,elbow:c,wrist:w,direction:d,across:x,tip,gap}=armPose(s.q,arm);
      base([b[0],0,7]);column([b[0],0,82]);pad([b[0],0,142]);
      joints[0](b);joints[1](c);joints[2](w);
      links[0](midpoint(b,c),span(b,c));links[1](midpoint(c,w),span(c,w));
      links[2](shift(w,d,44),span(w,tip));
      const z=d.map(v=>-v),R=basis(x,cross(z,x),z);
      beam(shift(w,d,88),R);badge(shift(w,d,77),R);
      for(const [side,bar,contact] of fingers){
        const p=shift(tip,x,side*(gap+4));
        bar(shift(p,d,-20),R);contact(p,R);
      }
    });
  }
  const pos=new Float64Array(shapes.length*3),rot=new Float64Array(shapes.length*9);
  const renderState={time:-1,qpos:new Float64Array(16),xpos:pos,xmat:rot};
  return {visual:{shapes,meshes:{}},model:{},mj:{renderState,mj_fwdPosition(){for(const paint of moves)paint()}},
    data:{get qpos(){return s.q},get time(){return s.revision}}};
}
