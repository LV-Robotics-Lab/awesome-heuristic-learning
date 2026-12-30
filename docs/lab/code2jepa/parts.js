// All dimensions below are mm. Only decorative surfaces, labels and the
// dark work mat are drawn here. The collision dimensions live in fixture.js.
import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../copula/RoundedBoxGeometry.js';
const {PI}=Math;
const m=x=>x*.001;
const v=p=>new T.Vector3(...p.map(m));
const shell=0xe5eaf1,ink=0x172336,rail=0x58697b,blue=0x436dcb,orange=0xf2733f;
const palette=[0x5193fa,0x31c488,0xf56d46,0xf7bf38];
const paint=(color,metalness=.08,roughness=.52)=>new T.MeshStandardMaterial({color,metalness,roughness});
function part(parent,shape,at,surface,shadow=true){
  const mat=surface.isMaterial?surface:paint(surface);
  const obj=new T.Mesh(shape,mat);
  parent.add(obj);obj.position.copy(v(at));obj.castShadow=shadow;obj.receiveShadow=true;
  return obj;
}
function block(parent,at,size,surface,r=.7){
  const [x,y,z]=size.map(m);
  const geo=r?new RoundedBoxGeometry(x,y,z,2,m(Math.min(...size.map(x=>x/2),r))):new T.BoxGeometry(x,y,z);
  return part(parent,geo,at,surface);
}
function round(parent,at,r,h,surface,axis=2,sides=36){
  const geo=new T.CylinderGeometry(m(r),m(r),m(h),sides);
  if(axis===2)geo.rotateX(PI/2);
  if(axis===0)geo.rotateZ(PI/2);
  return part(parent,geo,at,surface);
}
function shape(parent,s,surface,r){
  const obj=block(parent,s.at,s.dims,surface,r);
  obj.rotation.z=s.a;
  return obj;
}
function mat(cell,world){
  block(world,[0,0,-12],[720,480,23],paint(0x364257,.4,.43),10);
  block(world,[0,0,-4.9],[700,460,9],paint(0x151f2a,.11,.8),4);
  const c=document.createElement('canvas');c.width=2100;c.height=1380;
  const g=c.getContext('2d');g.translate(1050,690);g.scale(3,-3);
  g.fillStyle='#222e3b';g.fillRect(-350,-230,700,460);
  for(let i=-13;i<=13;i++)for(let j=-8;j<=8;j++){
    g.fillStyle=i%4===0&&j%4===0?'#596674':'#414e5b';
    g.beginPath();g.arc(i*25,j*25,.66,0,2*PI);g.fill();
  }
  g.lineWidth=.55;g.strokeStyle='#414f61';
  g.strokeRect(-337,-216,674,432);
  for(let i=-32;i<=32;i++)for(const sign of [-1,1]){
    const w=i%5?2:5;
    g.fillStyle='#5e6b77';g.fillRect(10*i,207*sign,.65,sign*w);
  }
  if(cell.task==='letters'||cell.task==='push'){
    if(cell.cheng){
      g.fillStyle='#2b3a4c';g.fillRect(-98,-141,196,62);
      g.lineWidth=.75;g.strokeStyle='#566e85';g.strokeRect(-98,-141,196,62);
    }
    cell.pieces.forEach((p,i)=>{
      g.save();g.translate(1000*p.goal[0],1000*p.goal[1]);
      for(const border of [true,false])for(const piece of p.shapes){
        const [x,y]=piece.at,[w,d]=piece.dims;
        g.fillStyle=border?'#'+palette[i].toString(16):'#324355';
        g.save();g.translate(x,y);g.rotate(piece.a);
        const a=border?1.9:0;
        g.beginPath();g.roundRect(-w/2-a,-d/2-a,w+2*a,d+2*a,1);g.fill();
        g.restore();
      }
      if(cell.cheng){
        g.scale(1,-1);g.fillStyle='#'+palette[i].toString(16);g.textAlign='center';
        g.font='bold 19px sans-serif';g.fillText(p.name,0,7);
      }
      g.restore();
    });
  }else if(cell.task==='cube'){
    g.save();
    const [x,y]=cell.pieces[0].p;
    g.translate(1000*x,1000*y);
    for(const a of [-1,1])for(const b of [-1,1]){
      g.strokeStyle='#8095aa';g.lineWidth=1;
      g.beginPath();g.moveTo(a*29,b*40);g.lineTo(a*40,b*40);g.lineTo(a*40,b*29);g.stroke();
    }
    g.restore();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  part(world,new T.PlaneGeometry(.697,.457),[0,0,0],new T.MeshStandardMaterial({map,roughness:.95}),false);
  for(const side of [-1,1])for(const end of [-1,1]){
    round(world,[333*side,212*end,.16],2.35,.55,paint(rail,.7,.45));
    round(world,[333*side,212*end,.55],1.12,.5,ink,2,6);
  }
}

function tool(cell,nodes,side){
  const cube=cell.task==='cube'&&!cell.cheng,hand=nodes[side<0?'L':'R'];
  const base=new T.Group();hand.add(base);
  if(cube)base.rotation.y=side*PI/2;
  // Local +Z joins the cable in the upright tool and the side flange in
  // the cube setup. In the latter the travel direction is local +Y.
  const housing=cube?46:60,bottom=cube?31:45;
  const span=cube?118:80;
  const mount=new T.Group();base.add(mount);if(cube)mount.rotation.z=PI/2;
  const metal=paint(0xa6b5c1,.68,.32),dark=paint(ink,.4,.38),accent=side<0?blue:orange;
  block(mount,[0,0,bottom+2],[span,19,6],metal,1.6);
  block(mount,[0,0,bottom+5],[span+1,24,4],dark,1.8);
  block(mount,[0,0,bottom+10],[span+2,25,11],shell,2.4);
  block(mount,[0,-12.3,bottom+11],[span*.62,1.2,4],dark);
  for(const s of [-1,1]){
    block(mount,[s*(span/2-4),0,bottom+10],[8,25.7,11.2],accent,1.8);
    for(const u of [-1,1]){
      round(mount,[s*(span/2-10),u*7,bottom+15.7],1.8,1,dark);
      round(mount,[s*(span/2-10),u*7,bottom+16.1],.8,.65,metal,2,6);
    }
  }
  round(base,[0,0,housing+3],17,9,dark);
  round(base,[0,0,housing+7],17.4,1.5,metal);
  round(base,[0,0,housing+11],14.5,7,accent);
  round(base,[0,0,housing+15],14.8,2.7,dark);
  round(base,[0,0,housing+18],9,4,metal);
  round(base,[0,0,housing+20],5,2,dark,2,10);
  const caps=[];
  for(const finger of cell.fingers.filter(f=>f.side===side)){
    const n=nodes[finger.name],s=finger.sign;
    shape(n,finger.finger,metal,1);
    shape(n,finger.foot,paint(0x253442,.05,.88),1);
    if(cube){
      block(n,[28*side,5*s,0],[6,8,17],dark);
      const cap=block(n,[17*side,9.5*s,0],[13,1,7],accent);
      caps.push({cap,s});
      for(const b of [-1,1])round(n,[9*side,10*s,b*4],1.4,1,dark,1,8);
    }else{
      block(n,[s*3.5,0,43],[8,16,6],dark);
      const cap=block(n,[s*5.4,0,28],[.8,8,14],accent);
      caps.push({cap,s});
      for(const h of [12,37])round(n,[s*5.4,0,h],1.6,.9,dark,0,8);
    }
  }
  return mask=>{
    for(const {cap,s} of caps){
      const bit=(side<0?1:4)*(s<0?1:2);
      const on=mask?.some(m=>m&bit);
      cap.material.color.set(on?0x4cd6a5:accent);
      cap.material.emissive.set(on?0x186955:0);
    }
  };
}

function cube(nodes,top=false){
  const colors=[[0xf3813d,0xe94446],[0x4288f3,0x25bf7f],[0xfbc837,0xf2f5fb]];
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    const index=[x,y,z],pitch=top?18:22,p=index.map(i=>i*pitch);
    const n=nodes[(top?z>0:x>0)?'face':'core'];
    block(n,p,[pitch-.2,pitch-.2,pitch-.2],0x111925,1.5);
    for(let axis=0;axis<3;axis++){
      const side=index[axis];if(!side)continue;
      const pos=p.slice(),size=Array(3).fill(pitch-3.4);pos[axis]+=side*(pitch/2-.15);size[axis]=.25;
      const face=top?(z===1&&axis!==2?1-axis:axis):(x===1&&axis!==0?3-axis:axis);
      const sign=top?(z===1&&axis===0?-side:side):(x===1&&axis===2?-side:side);
      block(n,pos,size,paint(colors[face][sign>0?1:0],.02,.39),.1);
    }
  }
}
function marker(cell,nodes,world){
  const glass=new T.MeshPhysicalMaterial({color:0x9dd0f6,roughness:.2,transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide});
  for(const w of cell.walls){
    if(w.name==='liner')continue;
    const pane=shape(world,w,glass,0);pane.castShadow=false;
  }
  const [gx,gy]=cell.pieces[0].goal.map(x=>x*1000);
  const radius=cell.cheng?36:38;
  round(world,[gx,gy,1],radius+1.8,2,0x546679);
  for(const h of [3,cell.cheng?233:78]){
    const rim=part(world,new T.TorusGeometry(m(radius),.0019,12,72),[gx,gy,h],0x95c7ef);
    rim.castShadow=false;
  }
  for(const [i,p] of cell.pieces.entries()){
    const node=nodes[p.name],color=i?0xef6641:0x4d89df;
    const [r,length]=p.shapes[0].dims,scale=length/154;
    round(node,[0,0,0],r,length-.6,shell,1);
    for(const [y,h,c] of [[60,34,color],[-72,10,color],[38,3,ink],[33,2,color],[-60,3,color]]){
      round(node,[0,y*scale,0],r+.04,h*scale,c,1);
    }
    for(let x=-2;x<=2;x++)round(node,[0,(66+x*3)*scale,0],r+.09,.45,ink,1);
    block(node,[0,-4,r-.1],[4,35,.18],color);
    block(node,[0,16,r-.1],[4,2,.18],rail);
  }
}
function earbuds(cell,nodes,world){
  for(const w of cell.walls)shape(world,w,shell,1.4);
  for(const [i,p] of cell.pieces.entries()){
    const node=nodes[p.name];
    const accent=i?orange:blue;
    shape(node,p.shapes[0],0xf5f6f8,5.4);
    shape(node,p.shapes[1],0xe5eaf0,2);
    block(node,[0,-27,-.9],[4.3,23,.25],accent);
    round(node,[0,0,9.25],5,.7,ink);
    round(node,[0,0,9.63],2.7,.2,rail);
    round(node,[0,0,9.82],1.5,.25,ink);
    for(const s of [-1,1])round(node,[s*1.7,-43.5,-5.2],.95,.35,0xf3ce6f,1);
  }
  const lid=nodes.lid;
  shape(lid,cell.lid,shell,2.5);
  for(const s of cell.rims??[])shape(lid,s,shell,1.25);
  for(const x of [-24,24]){
    round(lid,[x,-28,-1],11,.45,0xbecdd9);
    round(lid,[x,-28,-1.28],8,.25,0x7c94a8);
  }
  round(lid,[0,-28,4],5,.5,rail);
  round(lid,[0,-28,4.29],3.25,.22,0xd5dfeb);
  round(lid,[0,0,.6],3.5,76,paint(0xc0c8d0,.5,.33),0);
}
function tile(node,piece,i){
  const [w,d,h]=piece.shapes[0].dims;
  block(node,[0,0,0],[w,d,h],paint(palette[i],.09,.36),2);
  // Legible ink on both top and front faces. Its 0.1 mm clearance is
  // purely visual. Contacts and sensing use the single slab underneath.
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');g.fillStyle=i===3?'#41301d':'#fffdf5';
  g.font='bold 228px sans-serif';g.textAlign='center';g.fillText(piece.name,128,211);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const ink=new T.MeshStandardMaterial({map,transparent:true,depthWrite:false});
  part(node,new T.PlaneGeometry(.027,.027),[0,0,h/2+.1],ink,false);
  part(node,new T.PlaneGeometry(.017,.017),[0,-d/2-.1,0],ink,false).rotation.x=PI/2;
}
function pods(cell,nodes,world){
  for(const s of cell.walls)shape(world,s,Math.min(...s.dims)===4?0xb3c4d5:shell,1.1);
  for(const [i,p] of cell.pieces.entries()){
    const node=nodes[p.name],tint=i?orange:blue;
    shape(node,p.shapes[0],0xf6f8fa,4.6);
    shape(node,p.shapes[1],0xe6edf2,2.6);
    block(node,[0,-4,-15],[4,.5,13],tint,.24);
    round(node,[0,0,6.02],4.6,.3,ink);
    round(node,[0,0,6.26],3.6,.28,rail);
    round(node,[0,0,6.51],2.3,.28,tint);
    for(const x of [-1.5,1.5])round(node,[x,0,-25],1,.25,0xeacb83);
    const [x,y]=p.goal.map(a=>a*1000);
    round(world,[114+(i?23:-23),28,36.5],3.65,7,0xc9d3dd,0);
    round(world,[x,y,4.12],7.85,.25,tint);
    round(world,[x,y,4.35],6.78,.24,0x495569);
  }
  const lid=nodes.lid;
  shape(lid,cell.lid,0xe5eaf1,2.2);
  for(const s of cell.rims)shape(lid,s,shell,1);
  for(const x of [-13,13]){
    round(lid,[x,-28,-1.05],9,.25,0xbecdd9);
    round(lid,[x,-28,-1.24],7,.21,0x7c94a8);
  }
  round(lid,[0,-28,4],4,.5,rail);
  round(lid,[0,-28,4.28],2.6,.25,0xd5dfeb);
  round(lid,[0,0,.4],2.8,54,paint(0xc0c8d0,.5,.33),0);
}
export function assemble(scene,cell,nodes){
  mat(cell,scene);
  switch(cell.task){
    case 'cube':cube(nodes,cell.cheng);break;
    case 'bud':(cell.cheng?pods:earbuds)(cell,nodes,scene);break;
    case 'marker':marker(cell,nodes,scene);break;
    default:
      cell.pieces.forEach((piece,i)=>{
        if(cell.cheng)return tile(nodes[piece.name],piece,i);
        for(const s of piece.shapes)shape(nodes[piece.name],s,paint(palette[i],.05,.39),1.3);
      });
  }
  const hands=(cell.n===1?[-1]:[-1,1]).map(side=>tool(cell,nodes,side));
  return mask=>hands.forEach(t=>t(mask));
}
