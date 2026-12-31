import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const v=(...a)=>new T.Vector3(...a);
function triangles(m,i){
  const id=m.geom_dataid[i];
  const a=3*m.mesh_vertadr[id],b=3*m.mesh_faceadr[id],g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(m.mesh_vert.slice(a,a+3*m.mesh_vertnum[id]),3));
  g.setIndex(Array.from(m.mesh_face.subarray(b,b+3*m.mesh_facenum[id])));
  return g.toNonIndexed();
}
function shape(m,i){
  const [x,y,z]=m.geom_size.subarray(3*i,3*i+3);
  switch(m.geom_type[i]){
    case 2:return new T.SphereGeometry(x,24,16);
    case 3:return new T.CapsuleGeometry(x,2*y,12,48).rotateX(Math.PI/2);
    case 5:return new T.CylinderGeometry(x,x,2*y,48).rotateX(Math.PI/2);
    case 6:return new T.BoxGeometry(2*x,2*y,2*z);
    case 7:{const g=triangles(m,i);g.computeVertexNormals();return g}
    default:throw Error('Unsupported scene geometry');
  }
}
function floor(){
  const base=document.createElement('canvas');base.width=base.height=512;
  const c=base.getContext('2d'),g=c.createRadialGradient(280,220,35,256,256,350);
  g.addColorStop(0,'#436576');g.addColorStop(.66,'#263e4f');g.addColorStop(1,'#182937');
  c.fillStyle=g;c.fillRect(0,0,512,512);
  c.lineWidth=.8;c.strokeStyle='rgba(175,211,220,.13)';
  for(let i=0;i<=512;i+=16){
    c.beginPath();c.moveTo(0,i);c.lineTo(512,i);c.moveTo(i,0);c.lineTo(i,512);c.stroke();
  }
  const map=new T.CanvasTexture(base);map.colorSpace=T.SRGBColorSpace;
  const plane=new T.Mesh(new T.PlaneGeometry(3.2,3.2),new T.MeshStandardMaterial({map,roughness:.93}));
  plane.receiveShadow=true;plane.position.set(0,.1,-.0401);
  return plane;
}
function stroke(points,color,opacity=1,dash=false){
  const mat=dash?new T.LineDashedMaterial({color,transparent:true,opacity,dashSize:.005,gapSize:.002}):
    new T.LineBasicMaterial({color,transparent:true,opacity});
  const o=new T.Line(new T.BufferGeometry().setFromPoints(points),mat);
  if(dash)o.computeLineDistances();
  return o;
}
function outline(rings,color,opacity){
  const g=new T.Group();
  for(const ring of rings)g.add(stroke(ring.map(([x,y])=>v(.001*x,.001*y,0)),color,opacity));
  return g;
}
const place=(obj,x,y,r=0,z=.001)=>{
  obj.position.set(.001*x,.001*y,z);obj.rotation.z=r;
};
function overlays(scene,m){
  const marks=new T.Group();scene.add(marks);
  const target=new T.Group(),arrow=new T.Group(),ring=new T.Group();
  const start=new T.Mesh(new T.RingGeometry(.006,.009,32),new T.MeshBasicMaterial({color:0xffba4d,side:T.DoubleSide}));
  arrow.add(start);
  const handle=new T.Mesh(new T.BoxGeometry(1,.0025,.001),new T.MeshBasicMaterial({color:0xffb83d}));
  arrow.add(handle);
  const head=new T.Mesh(new T.ConeGeometry(.0042,.009,18).rotateZ(-Math.PI/2),new T.MeshBasicMaterial({color:0xffb83d}));
  arrow.add(head);
  for(const radius of [.008,.014])ring.add(new T.Mesh(new T.RingGeometry(radius,radius+.0013,32),
    new T.MeshBasicMaterial({color:0xff7f2c,side:T.DoubleSide,transparent:true,opacity:.92})));
  const ghosts=m.loops.map(ring=>outline(ring,0xffc061,.88));
  const zone=stroke([[-259,-209],[259,-209],[259,209],[-259,209],[-259,-209]].map(([x,y])=>v(x/1000,y/1000,.0003)),0x739ca9,.82);
  marks.add(target,arrow,ring,zone,...ghosts);
  m.goals.forEach(([x,y,r],k)=>{
    const tile=outline(m.loops[k],0x55f1d1,.85);
    place(tile,x,y,r,.0006);
    target.add(tile);
    const circle=new T.LineLoop(new T.BufferGeometry().setFromPoints(
      Array.from({length:40},(_,i)=>v(.008*Math.cos(i*Math.PI/20),.008*Math.sin(i*Math.PI/20),0))),
      new T.LineBasicMaterial({color:0x87fbe1,transparent:true,opacity:.43}));
    place(circle,x,y,0,.0007);target.add(circle);
  });
  const aim=new T.Mesh(new T.RingGeometry(.009,.0104,32),new T.MeshBasicMaterial({color:0x72eff9,side:T.DoubleSide}));
  marks.add(aim);
  return (data,pose,on)=>{
    marks.visible=on;
    const inRank=data.phase==='rank',mv=inRank?data.best:data.move;
    aim.visible=!!(inRank&&data.target);
    if(aim.visible)place(aim,data.target[0],data.target[1],0,.022);
    arrow.visible=!!(mv&&!data.done&&data.phase!=='return'&&data.phase!=='grade');
    ring.visible=pose.tip;
    if(ring.visible)ring.position.fromArray(pose.xyz,3*m.tip).setZ(.0212);
    ghosts.forEach((g,i)=>{
      g.visible=!!(arrow.visible&&i===mv[0]&&data.trajectory);
      if(g.visible)place(g,...data.trajectory.at(-1),.0216);
    });
    if(arrow.visible){
      const [,x,y,u,w]=mv,angle=Math.atan2(w-y,u-x),length=Math.hypot(u-x,w-y)*.001;
      place(arrow,x,y,angle,.0235);
      handle.scale.x=length;handle.position.x=length*.5;
      head.position.x=length;
    }
  };
}
export function stage(canvas,m,signal){
  const r=new T.WebGLRenderer({canvas,alpha:false,antialias:true});
  r.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(37,1,.007,9);
  cam.up.set(0,0,1);
  scene.background=new T.Color(0x1a2e39);
  const key=new T.DirectionalLight(0xfff6dc,2.1);
  key.position.set(-.65,-1.08,2.5);key.target.position.set(.02,.135,.19);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.73,right:.73,bottom:-.73,top:.73,near:.3,far:4.2});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00008;key.shadow.normalBias=.0006;
  const rim=new T.DirectionalLight(0xd2f1ff,1.42);rim.position.set(1,.45,1.9);
  scene.add(new T.HemisphereLight(0xc9e5ff,0xb9c1cb,1.16),key,key.target,rim,floor());
  const parts=Array.from({length:m.ngeom},(_,i)=>{
    const [x,y,z]=m.geom_rgba.slice(4*i,4*i+3);
    const color=new T.Color().setRGB(x,y,z,T.SRGBColorSpace);
    const letter=m.letterIds.indexOf(m.geom_bodyid[i]);
    const surface=new T.MeshStandardMaterial({color,roughness:letter>=0?.64:.46,
      metalness:letter>=0||i===m.table?.01:.25});
    const mesh=new T.Mesh(shape(m,i),surface);
    mesh.castShadow=mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
    mesh.userData.letter=letter;
    scene.add(mesh);return mesh;
  });
  const mark=overlays(scene,m),ctrl=new OrbitControls(cam,canvas);
  ctrl.enableDamping=false;ctrl.minDistance=.095;ctrl.maxDistance=3.4;
  ctrl.maxPolarAngle=Math.PI*.495;
  const render=()=>r.render(scene,cam);
  let active='board',last=null,guide=true,zoom=1;
  const views={
    board:[[.07,-.531,.827],[0,-.002,.044]],
    full:[[.78,-1.28,.935],[0,.225,.275]],
    overhead:[[0,-.0005,1.01],[0,0,0]],
    tip:[[.15,-.31,.39],[0,0,0]]
  };
  function setView(k){
    active=k;
    const [pos,look]=views[k];
    const at=v(...look);
    if(k==='tip'&&last){
      const {data,pose}=last;
      if(data.move&&pose.xyz[3*m.tip+2]>.06){
        at.set((data.move[1]+data.move[3])/2000,(data.move[2]+data.move[4])/2000,.026);
      }else at.fromArray(pose.xyz,3*m.tip);
    }
    ctrl.target.copy(at);
    cam.position.copy(v(...pos).sub(v(...look)).multiplyScalar(zoom).add(at));
    ctrl.update();render();
  }
  function draw(frame,show=true){
    const {data,pose}=frame;
    guide=show;last=frame;
    const {xyz,mat}=pose;
    for(let i=0;i<parts.length;i++){
      const g=parts[i],a=3*i,b=9*i;
      g.matrix.set(mat[b],mat[b+1],mat[b+2],xyz[a],
        mat[b+3],mat[b+4],mat[b+5],xyz[a+1],
        mat[b+6],mat[b+7],mat[b+8],xyz[a+2],0,0,0,1);
      g.matrixWorldNeedsUpdate=true;
      g.material.emissive.setHex(show&&g.userData.letter>=0&&g.userData.letter===data.glyph&&!data.done?0x332207:0);
    }
    mark(data,pose,show);
    if(active==='tip')setView('tip');else render();
  }
  ctrl.addEventListener('change',render);
  ctrl.addEventListener('start',()=>{active='manual'});
  const onResize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    r.setSize(w,h,false);cam.aspect=w/h;
    zoom=Math.max(1,1.03/cam.aspect);
    cam.updateProjectionMatrix();
    if(active==='manual')render();else setView(active);
  };
  const obs=new ResizeObserver(onResize);obs.observe(canvas);onResize();
  signal.addEventListener('abort',()=>{
    obs.disconnect();ctrl.dispose();
    scene.traverse(g=>{g.geometry?.dispose();g.material?.map?.dispose();g.material?.dispose()});
    r.dispose();
  },{once:true});
  return {setView,draw};
}
