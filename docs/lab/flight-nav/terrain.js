import * as T from '../vendor/three.module.min.js';
import {add} from './airframe.js';

const tau=Math.PI*2;
const paint=(color,roughness=.8)=>new T.MeshStandardMaterial({color,roughness});
function grid(parent,w,d){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const x=canvas.getContext('2d');
  x.fillStyle='#c9d3d2';x.fillRect(0,0,256,256);
  x.strokeStyle='#afbfbd';x.lineWidth=2;
  x.strokeRect(.5,.5,255,255);
  x.fillStyle='#90a69f';
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    x.fillRect(i*128-1,j*128-7,2,14);x.fillRect(i*128-7,j*128-1,14,2);
  }
  const tex=new T.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(w/2,d/2);
  tex.colorSpace=T.SRGBColorSpace;
  const ground=add(parent,new T.PlaneGeometry(w,d),new T.MeshLambertMaterial({map:tex}));
  ground.rotation.x=-Math.PI/2;
}
function shadow(parent,x,z,w,d,opacity){
  const node=add(parent,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
    color:0x1c384d,transparent:true,depthWrite:false,opacity
  }),x,.005,z);
  node.rotation.x=-Math.PI/2;
  return node;
}

function cave(parent,g,plane){
  const shell=new T.InstancedMesh(new T.PlaneGeometry(.201,.201),new T.MeshLambertMaterial({
    clippingPlanes:[plane],side:T.FrontSide
  }),g.length/4);
  const o=new T.Object3D(),normal=new T.Vector3(0,0,1),stone=new T.Color();
  for(let i=0;i<g.length;i+=4){
    const a=g[i+3],s=Math.sign(a);
    const n=new T.Vector3(Math.abs(a)===1?s:0,Math.abs(a)===3?s:0,Math.abs(a)===2?-s:0);
    o.position.set(g[i],g[i+2],-g[i+1]);o.quaternion.setFromUnitVectors(normal,n);
    o.updateMatrix();shell.setMatrixAt(i/4,o.matrix);
    stone.set(n.y>.5?0xbfc3b4:0x7e938e);
    stone.offsetHSL(.013*Math.sin(g[i]+g[i+1]),-.012,.047*Math.sin(g[i+2]*7));
    shell.setColorAt(i/4,stone);
  }
  parent.add(shell);
}

function solids(parent,g,map,plane){
  if(!g.length)return;
  const forest=map==='forest';
  // Chunk the tree cloud to cull distant boxes without thinning the visible geometry.
  const groups=new Map();
  const geo=new T.BoxGeometry(),mat=new T.MeshLambertMaterial({clippingPlanes:[plane]});
  for(let i=0;i<g.length;i+=6){
    const key=forest?Math.floor(g[i]/5)*32+Math.floor(g[i+1]/5):1;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i);
  }
  const frame=new T.Object3D(),color=new T.Color();
  for(const list of groups.values()){
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    let n=0;
    for(const i of list){
      const x=g[i],y=g[i+1],z=g[i+2],w=g[i+3],d=g[i+4],h=g[i+5];
      frame.position.set(x,z,-y);frame.scale.set(w,h,d);
      frame.updateMatrix();mesh.setMatrixAt(n,frame.matrix);
      if(forest)color.set((z<1.1||h>.55)?0x72574d:z<3.3?0x316657:0x74a061);
      else color.set((z-.5*h)>.25?0x85a3b5:0x568091);
      color.offsetHSL(.013*Math.sin(x+y),0,.054*Math.sin(x*.52+y*.31)+.017*Math.min(z,6));
      mesh.setColorAt(n++,color);
    }
    parent.add(mesh);
  }
  if(forest)return;
  const feet=[];
  for(let i=0;i<g.length;i+=6)if(g[i+2]-.5*g[i+5]<.04&&g[i+5]>.08)feet.push(i);
  const pads=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    color:0x1b5264,transparent:true,depthWrite:false,opacity:.21}),feet.length);
  frame.rotation.x=-Math.PI/2;
  for(const [j,i] of feet.entries()){
    frame.position.set(g[i]+.035,.006,-g[i+1]+.06);
    frame.scale.set(g[i+3]+.18,g[i+4]+.25,1);
    frame.updateMatrix();pads.setMatrixAt(j,frame.matrix);
  }
  parent.add(pads);
}
function mobile(parent,plane,h){
  // Collision extends up the entire column. Bands are markings on its surface.
  const g=new T.Group();parent.add(g);
  const mat=(c,r)=>Object.assign(paint(c,r),{clippingPlanes:[plane]});
  const dark=mat(0x772e20),body=mat(0xf56837),light=mat(0xffe6b7,.24);
  add(g,new T.CylinderGeometry(.4,.4,h,32),body,0,h*.5,0);
  for(let z=.28;z<h-.22;z+=1.5){
    add(g,new T.CylinderGeometry(.403,.403,.11,32),light,0,z,0);
    add(g,new T.CylinderGeometry(.404,.404,.03,32),dark,0,z-.087,0);
  }
  shadow(g,.04,.03,.92,.92,.18);
  return g;
}
function beacon(parent,goal){
  const g=new T.Group();parent.add(g);
  const green=new T.MeshBasicMaterial({color:0x10f6af});
  const border=new T.MeshBasicMaterial({color:0x006b5a});
  for(const [r,m] of [[.52,border],[.48,green]]){
    add(g,new T.TorusGeometry(r,.026,8,44,tau),m).rotation.y=Math.PI/2;
  }
  add(g,new T.CylinderGeometry(.012,.012,goal[2],6),border,0,-goal[2]/2,0);
  add(g,new T.RingGeometry(.46,.5,36),green,0,-goal[2]+.016,0).rotation.x=-Math.PI/2;
  g.position.set(goal[0],goal[2],-goal[1]);
  return g;
}

export function terrain(parent,geometry,frame,cfg,plane){
  const g=new T.Group();parent.add(g);
  grid(g,frame[16],frame[17]);
  if(cfg.map_type==='cave')cave(g,geometry,plane);
  else solids(g,geometry,cfg.map_type,plane);
  const patrol=cfg.task===0?Array.from({length:frame[19]},()=>mobile(g,plane,frame[18])):[];
  if(cfg.task===0)beacon(g,frame.subarray(12,15));
  return {group:g,move(c){
    patrol.forEach((g,j)=>g.position.set(c.movers[j*2],0,-c.movers[j*2+1]));
  }};
}
