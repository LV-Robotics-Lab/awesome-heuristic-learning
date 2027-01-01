import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const V=(...v)=>new T.Vector3(...v);
const solid=(color,props)=>new T.MeshStandardMaterial({color,metalness:.04,roughness:.68,...props});
const matrix=({p,r})=>new T.Matrix4().set(r[0],r[1],r[2],p[0],r[3],r[4],r[5],p[1],r[6],r[7],r[8],p[2],0,0,0,1);
const unit=new T.BoxGeometry();
const color=a=>new T.Color().setRGB(...a,T.SRGBColorSpace);

// Draw the simulator's published visual G1 on the exact body poses of its collision model.
function robot(scene,{spec,mesh},ghost=false) {
  const body=Array.from({length:31},()=>new T.Group()),group=new T.Group();
  group.add(...body);scene.add(group);
  const coat=solid(0xe8ebee,{metalness:.27,roughness:.38});
  const rubber=solid(0x293443,{metalness:.18,roughness:.49});
  const visor=solid(0x102431,{metalness:.4,roughness:.19});
  const echo=new T.MeshBasicMaterial({color:0x008572,transparent:true,opacity:.28,depthWrite:false,side:T.FrontSide});
  const parts=new Map();
  for(const {name,vOffset,vCount,iOffset,iCount} of spec.meshes){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(mesh,vOffset,vCount*3),3));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(mesh,iOffset,iCount),1));
    geo.computeVertexNormals();parts.set(name,geo);
  }
  for(const {mesh:name,pos,quat,rgba,link} of spec.geoms){
    const piece=new T.Mesh(parts.get(name),ghost?echo:name==='head_link'?visor:rgba[0]<.4?rubber:coat);
    piece.position.fromArray(pos);
    piece.quaternion.set(quat[1],quat[2],quat[3],quat[0]);
    piece.castShadow=piece.receiveShadow=!ghost;
    body[link].add(piece);
  }
  group.visible=false;
  return {
    paint(frames,at=0) {
      group.visible=!!frames;
      if(!frames)return;
      for(let i=1;i<31;i++) {
        const q=at*217+93+i*4;
        body[i].position.fromArray(frames,at*217+i*3);
        body[i].quaternion.set(frames[q+1],frames[q+2],frames[q+3],frames[q]).normalize();
      }
    },
    root:body[1].position,head:body[16].position
  };
}

function floor(scene) {
  const paper=document.createElement('canvas');paper.width=paper.height=512;
  const c=paper.getContext('2d');
  c.fillStyle='#d6e0e5';c.fillRect(0,0,512,512);
  c.fillStyle='#cedbe0';c.fillRect(0,0,256,256);c.fillRect(256,256,256,256);
  c.strokeStyle='#abbec7';c.lineWidth=1.8;
  c.strokeRect(0,0,512,512);
  for(let x=0;x<2;x++)for(let y=0;y<2;y++){
    c.beginPath();c.arc(x*256,y*256,3,0,2*Math.PI);c.fillStyle='#93a6af';c.fill();
  }
  const tile=new T.CanvasTexture(paper);tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.repeat.set(70,70);tile.colorSpace=T.SRGBColorSpace;tile.anisotropy=4;
  const sheet=new T.Mesh(new T.PlaneGeometry(70,70),solid(0xffffff,{map:tile,roughness:1}));
  sheet.receiveShadow=true;sheet.position.z=-.001;scene.add(sheet);
}
function arena(scene,{boxes,waves}) {
  floor(scene);
  const blocks=new T.InstancedMesh(unit.clone(),solid(0xffffff),boxes.length);
  const rim=new T.EdgesGeometry(unit),lines=[];
  const v=V(),a=rim.attributes.position;
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i],pose=matrix(b).scale(V(...b.size).multiplyScalar(2));
    blocks.setMatrixAt(i,pose);
    const palette=color(b.color).lerp(new T.Color(0x8ca3ab),.14);
    blocks.setColorAt(i,palette);
    for(let j=0;j<a.count;j++){
      v.fromBufferAttribute(a,j).applyMatrix4(pose);
      lines.push(v.x,v.y,v.z);
    }
  }
  rim.dispose();
  const wire=new T.BufferGeometry();
  wire.setAttribute('position',new T.Float32BufferAttribute(lines,3));
  scene.add(new T.LineSegments(wire,new T.LineBasicMaterial({color:0x334758,transparent:true,opacity:.26,depthWrite:false})));
  blocks.receiveShadow=true;blocks.castShadow=true;scene.add(blocks);
  const {cols,rows,size,heights}=waves;
  const field=new T.PlaneGeometry(2*size[0],2*size[1],cols-1,rows-1);
  const rgb=[],base=color(waves.color);
  for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){
    const h=heights[(rows-1-row)*cols+j];
    field.attributes.position.setZ(row*cols+j,h*size[2]);
    const c=base.clone().lerp(new T.Color(0xc2eee8),.42*h);
    rgb.push(c.r,c.g,c.b);
  }
  field.setAttribute('color',new T.Float32BufferAttribute(rgb,3));field.computeVertexNormals();
  const wave=new T.Mesh(field,solid(0xffffff,{vertexColors:true}));
  wave.applyMatrix4(matrix(waves));wave.receiveShadow=true;wave.castShadow=true;scene.add(wave);
}
function markers(scene) {
  const group=new T.Group();scene.add(group);
  const mint=new T.MeshBasicMaterial({color:0x16746c});
  const flags=new T.InstancedMesh(unit.clone(),mint,2);
  const end=new T.InstancedMesh(unit.clone(),mint,24);
  group.add(end,flags);
  const mat=new T.Matrix4();
  return region=>{
    group.rotation.z=region.heading*Math.PI/180;
    for(let i=0;i<24;i++)end.setMatrixAt(i,mat.makeScale(.048,.112,.006).setPosition(region.u1,(i-11.5)*.16,.012));
    for(let i=0;i<2;i++)flags.setMatrixAt(i,mat.makeScale(.04,.04,.78).setPosition(region.u1,(i?1:-1)*2.03,.39));
    for(const x of [flags,end]){x.instanceMatrix.needsUpdate=true;x.computeBoundingSphere()}
  };
}
function dots(scene) {
  const clouds=[0xff5c20,0x00d7ca].map((color,i)=>{
    const a=new T.InstancedMesh(new T.SphereGeometry(i?.011:.014,8,6),new T.MeshBasicMaterial({color}),49);
    const b=new T.InstancedMesh(new T.SphereGeometry(i?.013:.016,8,6),new T.MeshBasicMaterial({color:i?0x005461:0x943311,side:T.BackSide}),49);
    for(const cloud of [a,b]){cloud.userData.patch=i;cloud.frustumCulled=false;scene.add(cloud)}
    return [a,b];
  });
  const at=new T.Matrix4();
  const halo=new T.Mesh(new T.SphereGeometry(.024,12,8),new T.MeshBasicMaterial({
    color:0xffffb7,side:T.BackSide,depthWrite:false
  }));
  halo.visible=false;scene.add(halo);
  return (f,on,selected)=>{
    halo.visible=on&&selected>=0;
    if(halo.visible)halo.position.fromArray(f.points,3*selected).add(V(0,0,selected<49?.016:.028));
    for(let i=0;i<2;i++){
      const pair=clouds[i];
      for(const cloud of pair)cloud.visible=!!on;
      if(!on)continue;
      for(let j=0;j<49;j++){
        const k=(49*i+j)*3;
        at.makeTranslation(f.points[k],f.points[k+1],f.points[k+2]+.016+i*.012);
        for(const cloud of pair)cloud.setMatrixAt(j,at);
      }
      for(const cloud of pair){cloud.instanceMatrix.needsUpdate=true;cloud.boundingSphere=null}
    }
  };
}

export function stage(canvas,data,signal,onSample) {
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(40,1,.018,72);camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=.42;orbit.maxDistance=19;orbit.maxPolarAngle=1.52;
  scene.background=new T.Color(0xecf3f6);scene.fog=new T.Fog(0xecf3f6,6,21);
  const sun=new T.DirectionalLight(0xfff8ed,2.04),fill=new T.DirectionalLight(0xe0f0ff,.66);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.007;sun.shadow.bias=-.00025;
  Object.assign(sun.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.15,far:17});
  sun.shadow.camera.updateProjectionMatrix();
  fill.position.set(-4,2,4);
  scene.add(sun,sun.target,fill,new T.HemisphereLight(0xffffff,0xb3c4d7,1.77));
  arena(scene,data);
  const course=markers(scene),primary=robot(scene,data),other=robot(scene,data,true),queries=dots(scene);
  const arrow=new T.Group(),orange=new T.MeshBasicMaterial({color:0xff560f,depthWrite:false,depthTest:false,transparent:true,opacity:.88});
  const cone=new T.Mesh(new T.ConeGeometry(.062,.2,20),orange);
  const shaft=new T.Mesh(new T.CylinderGeometry(.015,.015,.57,16),orange);
  cone.position.y=.75;shaft.position.y=.37;cone.renderOrder=shaft.renderOrder=5;
  arrow.add(shaft,cone);arrow.visible=false;scene.add(arrow);
  const forward=V(),left=V(),watch=V(),delta=V(),where=V();
  let framing='follow',recenter=true,region,painting=false,dead=false;
  function draw(){
    if(dead)return;
    painting=true;orbit.update();
    if(arrow.visible)arrow.scale.setScalar(Math.min(1.55,camera.position.distanceTo(arrow.position)*.186));
    renderer.render(scene,camera);painting=false;
  }
  orbit.addEventListener('change',()=>{if(!painting)draw()});
  function resize(){
    const {width,height}=canvas.getBoundingClientRect();
    if(!width||!height)return;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  let press;
  canvas.addEventListener('pointerdown',e=>{press=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null},{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!press||!e.isPrimary||Math.hypot(e.clientX-press[0],e.clientY-press[1])>4)return;
    press=null;
    const r=canvas.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    let hit=null;
    for(const rec of ray.intersectObjects(scene.children,true)) {
      let visible=true;
      for(let p=rec.object;p;p=p.parent)visible&&=p.visible;
      if(!visible)continue;
      if(rec.object.userData.patch!==undefined){hit=rec;break}
      if(rec.object.isMesh&&!rec.object.material.transparent)break;
    }
    onSample(hit?hit.object.userData.patch*49+hit.instanceId:-1);
  },{signal});
  signal.addEventListener('abort',()=>{
    dead=true;observer.disconnect();orbit.dispose();sun.shadow.dispose();
    const shapes=new Set(),mats=new Set();
    scene.traverse(m=>{if(m.geometry)shapes.add(m.geometry);if(m.material)mats.add(m.material)});
    shapes.forEach(g=>g.dispose());mats.forEach(m=>{m.map?.dispose();m.dispose()});
    scene.clear();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {
    lane(info){
      region=info;course(info);
      const rad=region.heading*Math.PI/180;
      forward.set(Math.cos(rad),Math.sin(rad),0);left.set(-forward.y,forward.x,0);
      recenter=true;
    },
    camera(name){framing=name;recenter=true},
    paint(frame,pose,scan,ghost,at,push,selected) {
      if(dead||!region)return;
      primary.paint(frame.poses,pose);other.paint(ghost?.poses,at);
      queries(frame,scan,selected);
      const base=primary.root;
      arrow.visible=!!push;
      if(push){
        const kick=V(...push.slice(0,3));
        arrow.position.copy(base);
        arrow.quaternion.setFromUnitVectors(V(0,1,0),kick.normalize());
      }
      watch.copy(base);
      if(framing==='course')watch.copy(forward).multiplyScalar(region.u1*.5);
      else {
        watch.addScaledVector(forward,framing==='side'?.18:.31);
        if(framing==='feet')watch.z-=.45;
        else watch.z-=.04;
      }
      if(recenter){
        const [x,y,z]={
          follow:[-1.25,-2.28,1.36],side:[.08,-2.71,.51],feet:[-.9,-.86,.74],
          course:[-region.u1*.76,-1.5,region.u1*.9],front:[2.05,-1.64,1.32]
        }[framing];
        where.copy(forward).multiplyScalar(x).addScaledVector(left,y);where.z=z;
        camera.position.copy(watch).add(where);
        scene.fog.near=framing==='course'?18:6;scene.fog.far=framing==='course'?33:21;
        recenter=false;
      }else{delta.copy(watch).sub(orbit.target);camera.position.add(delta)}
      orbit.target.copy(watch);
      sun.target.position.copy(base);sun.position.copy(base).addScaledVector(left,-3.2).addScaledVector(forward,2.6);
      sun.position.z+=6;
      draw();
    }
  };
}
