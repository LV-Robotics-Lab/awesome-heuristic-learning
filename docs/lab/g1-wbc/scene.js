import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {assets} from '../boneseed/source.js';
import {joints,contacts} from './rig.js';

const V=(...v)=>new T.Vector3(...v);
const up=V(0,0,1);
const parts=joints.map(([parent,p,r,a])=>({
  parent,p:V(...p),rest:new T.Quaternion().setFromEuler(new T.Euler(...r,'ZYX')),a:V(...a)
}));
const ankle=Math.fround(500*Math.fround(Math.fround(Math.PI)/180000));

function body(scene){
  const links=Array.from({length:30},()=>new T.Group());
  scene.add(links[0]);
  for(const [i,{parent,p}] of parts.entries()){
    links[parent].add(links[i+1]);
    links[i+1].position.copy(p);
  }
  const twist=new T.Quaternion();
  function set({q,imu,xy},goal){
    links[0].position.set(xy[0],xy[1],0);
    links[0].quaternion.fromArray(imu).normalize();
    for(const [i,{rest,a}] of parts.entries()){
      // AnkleCoordinates::policy maps both raw readings and raw commands to model angles.
      const v=(goal?.[i]??q[i])-((i===4||i===10)?ankle:0);
      links[i+1].quaternion.copy(rest).multiply(twist.setFromAxisAngle(a,v));
    }
  }
  return {links,set,base:links[0]};
}

function attach({scene:{parts},buf},pose,ghost){
  const shell=new T.MeshStandardMaterial({color:0xe6ebef,roughness:.37,metalness:.22});
  const dark=new T.MeshStandardMaterial({color:0x273142,roughness:.51,metalness:.22});
  const glass=new T.MeshStandardMaterial({color:0x112337,roughness:.21,metalness:.34});
  const teal=new T.MeshBasicMaterial({color:0x009983,transparent:true,opacity:.40,depthWrite:false});
  let p=0;
  // Shared G1 mesh offsets include head and logo. Rigid rubber hands stand in for
  // the unobserved fingers. The recording contains 29 body angles only.
  for(const [k,name,black,offset,n,m] of parts){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(buf,p,n*3),3));p+=12*n;
    geo.setIndex(new T.BufferAttribute(new Uint16Array(buf,p,m*3),1));p=(p+6*m+3)&~3;
    geo.translate(...offset);geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,name==='head_link.STL'?glass:black?dark:shell);
    mesh.castShadow=true;
    pose.links[k-1].add(mesh);
    if(k>1&&k<=16)ghost.links[k-1].add(new T.Mesh(geo,teal));
  }
  if(p!==buf.byteLength)throw Error('Invalid G1 mesh sizes');
}

function floor(scene){
  const pad=document.createElement('canvas');pad.width=pad.height=512;
  const c=pad.getContext('2d');
  c.fillStyle='#dbe5ea';c.fillRect(0,0,512,512);
  c.fillStyle='#d6e1e7';c.fillRect(0,0,256,256);c.fillRect(256,256,256,256);
  c.strokeStyle='#acbec6';c.lineWidth=1.8;
  c.strokeRect(0,0,512,512);
  for(const x of [0,256,512])for(const y of [0,256,512]){
    c.strokeStyle='#9eb2ba';c.beginPath();c.moveTo(x-8,y);c.lineTo(x+8,y);
    c.moveTo(x,y-8);c.lineTo(x,y+8);c.stroke();
  }
  const map=new T.CanvasTexture(pad);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(120,120);map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const slab=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshStandardMaterial({map,roughness:1}));
  slab.receiveShadow=true;slab.position.z=-.001;scene.add(slab);
}

export function studio(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setClearColor(0xd6e1e7);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,130);
  camera.up.copy(up);camera.position.set(3,-4,2.5);
  const control=new OrbitControls(camera,canvas);
  control.minZoom=.5;control.maxZoom=5;
  control.maxPolarAngle=Math.PI*.49;control.enablePan=false;
  const pose=body(scene),ghost=body(scene);
  const mark=new T.Group();
  const overlay=(geo,color,opacity,order)=>{
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity,depthTest:false,depthWrite:false}));
    mesh.renderOrder=order;mark.add(mesh);return mesh;
  };
  overlay(new T.TorusGeometry(.076,.004,8,56),0xff5e1b,.85,4);
  overlay(new T.CylinderGeometry(.005,.005,.245,12),0xf85b14,.9,5).rotation.x=Math.PI/2;
  overlay(new T.SphereGeometry(.023,18,12),0xfff4de,1,6);
  overlay(new T.SphereGeometry(.015,18,12),0xff641b,1,7);
  scene.add(mark);
  floor(scene);
  const sun=new T.DirectionalLight(0xfff9ec,1.72);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1.5,right:1.5,top:1.5,bottom:-1.5,near:.1,far:12});
  sun.shadow.normalBias=.004;sun.shadow.bias=-.0002;
  scene.add(sun,sun.target,new T.HemisphereLight(0xf5faff,0xd8e2ef,1.58));
  const rim=new T.DirectionalLight(0xd7f3ff,.84);
  rim.position.set(-3,3,3);scene.add(rim);
  const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x08796e}));
  line.frustumCulled=false;scene.add(line);
  const v=V(),delta=V(),pivot=V(0,0,.665);
  let loaded=false,setting=false,last=null;
  function draw(){if(!setting&&loaded&&last&&!signal.aborted)renderer.render(scene,camera)}
  function update(){
    setting=true;control.update();setting=false;draw();
  }
  function reset(){
    control.target.copy(pivot);camera.position.set(5.4,-2.8,1.85).add(pivot);
    camera.zoom=1;camera.updateProjectionMatrix();update();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const span=Math.max(.88,.79*h/w);
    camera.bottom=-(camera.top=span);camera.left=-(camera.right=span*w/h);
    camera.updateProjectionMatrix();draw();
  }
  function paint(data){
    last=data;
    const {xy,trail,axis,target,showTarget}=data;
    pose.set(data);
    pose.base.updateMatrixWorld(true);
    let height=-Infinity;
    for(const [k,p,r] of contacts){
      const z=v.fromArray(p).applyMatrix4(pose.links[k].matrixWorld).z;
      height=Math.max(height,r-z);
    }
    pose.base.position.z=height;
    ghost.base.visible=!!(target&&showTarget);
    if(ghost.base.visible){
      ghost.set(data,target);ghost.base.position.z=height;
    }
    mark.visible=Number.isInteger(axis)&&axis>=0&&axis<15;
    if(mark.visible){
      const link=pose.links[axis+1];
      if(mark.parent!==link){
        link.add(mark);
        mark.quaternion.setFromUnitVectors(up,parts[axis].a);
      }
    }
    const n=trail?.length??0;
    let a=line.geometry.attributes.position;
    if(!a||a.count<n){
      line.geometry.dispose();line.geometry=new T.BufferGeometry();
      a=new T.BufferAttribute(new Float32Array(3*Math.max(256,n*2)),3).setUsage(T.DynamicDrawUsage);
      line.geometry.setAttribute('position',a);
    }
    for(let i=0;i<n;i++)a.setXYZ(i,trail[i][0],trail[i][1],.003);
    a.needsUpdate=true;line.geometry.setDrawRange(0,n);
    pivot.set(xy[0],xy[1],.665);
    delta.copy(pivot).sub(control.target);
    control.target.copy(pivot);camera.position.add(delta);
    sun.position.set(2,-1.8,5).add(pivot);sun.target.position.copy(pivot);
    update();
  }
  control.addEventListener('change',draw);
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  resize();reset();
  const ready=assets(signal).then(data=>{
    if(signal.aborted)return;
    attach(data,pose,ghost);loaded=true;draw();
  });
  signal.addEventListener('abort',()=>{
    observer.disconnect();control.dispose();
    const materials=new Set(),geos=new Set();
    scene.traverse(o=>{if(o.material)materials.add(o.material);if(o.geometry)geos.add(o.geometry)});
    for(const m of materials){m.map?.dispose();m.dispose()}
    for(const geo of geos)geo.dispose();
    sun.shadow.dispose();renderer.dispose();
  },{once:true});
  return {paint,reset,ready};
}
