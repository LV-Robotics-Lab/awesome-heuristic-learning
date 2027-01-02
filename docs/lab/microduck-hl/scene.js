import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {local} from './archive.js';

export async function scene(info,canvas,select,signal){
  const {buffer}=await local('geometry.bin',info.visual,signal);
  if(signal.aborted)return;
  const world=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.003,20);
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=.18;orbit.maxDistance=2;orbit.maxPolarAngle=Math.PI*.49;
  world.background=new T.Color('#c9d9db');
  world.fog=new T.Fog('#c9d9db',.55,3.4);
  const key=new T.DirectionalLight(0xfff8de,2.15);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.29,right:.29,top:.29,bottom:-.29,near:.01,far:2.5});
  key.shadow.mapSize.set(768,768);key.shadow.bias=-.00013;key.shadow.normalBias=.0006;
  world.add(key,key.target,new T.HemisphereLight(0xfffdf9,0xc0d5de,1.95));
  const rim=new T.DirectionalLight(0xe2f7ff,1.35);rim.position.set(-.8,.65,1);world.add(rim);
  let offset=0;
  const geometries={};
  for(const [name,[v,f]] of Object.entries(info.meshes)){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,offset,v*3),3));offset+=v*12;
    geo.setIndex(new T.BufferAttribute(new Uint32Array(buffer,offset,f*3),1));offset+=f*12;
    geo.computeVertexNormals();geometries[name]=geo;
  }
  const bodies=Array.from({length:16},()=>new T.Group());world.add(...bodies);
  for(const [id,name,pos,q,c] of info.pieces){
    const color=new T.Color().setRGB(...c,T.SRGBColorSpace);
    const item=new T.Mesh(geometries[name],new T.MeshStandardMaterial({color,roughness:.56,metalness:.16}));
    item.position.fromArray(pos);item.quaternion.set(q[1],q[2],q[3],q[0]);item.castShadow=true;item.receiveShadow=true;
    bodies[id].add(item);
  }
  // Mark precise distances and friction boundaries in the world frame.
  function plane(x,y,w,h,z,color){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({color}));
    mesh.position.set(x,y,z);mesh.receiveShadow=true;world.add(mesh);
    return mesh;
  }
  plane(5,0,20,10,-.0004,0x839698);
  for(const [a,b,color] of [[-1,3,0x94acb7],[3,7,0x94b4b3],[7,11,0x9eaec2]]){
    plane((a+b)/2,0,b-a,1.28,0,color);
  }
  for(const y of [-.5,.5])plane(5,y,12,.009,.00005,0xffffff);
  for(let i=-5;i<=105;i++){
    const x=i/10;
    if(i%10===0)plane(x,0,.003,1.28,.00009,i===100?0xff5c25:0xdfe8eb);
    for(const sign of [-1,1]){
      plane(x,sign*.171,.002,i%5?.012:.028,.00012,0xfafcfc);
      if(i%5)continue;
      const label=document.createElement('canvas');label.width=256;label.height=96;
      const ctx=label.getContext('2d');ctx.textAlign='center';ctx.font='bold 56px monospace';
      ctx.fillStyle='#274559';ctx.fillText(x.toFixed(1)+' m',128,67);
      const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
      const mark=new T.Mesh(new T.PlaneGeometry(.135,.051),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
      mark.position.set(x+.1,sign*.185,.00018);mark.rotation.z=sign>0?Math.PI:0;
      world.add(mark);
    }
  }
  // Ground indicators sit just outside the real soles.
  const disks=[6,15].map((i,k)=>{
    const disk=new T.Mesh(new T.RingGeometry(.029,.034,40),new T.MeshBasicMaterial({color:k?0xdd5026:0x0c7567,transparent:true}));
    world.add(disk);return disk;
  });
  const arrow=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),.115,0xf05416,.04,.029);
  world.add(arrow);
  const target=new T.Vector3();
  function draw(){renderer.render(world,camera)}
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw();
  }
  function view(){
    const pos=select.value==='feet'?[.15,-.3,.075]:select.value==='side'?[0,-.55,.076]:[.31,-.475,.205];
    camera.position.set(...pos).add(target);orbit.target.copy(target);orbit.update();draw();
  }
  const obs=new ResizeObserver(size);obs.observe(canvas);
  orbit.addEventListener('change',draw);
  let latest;
  select.onchange=()=>{if(latest)paint(...latest);view()};
  signal.addEventListener('abort',()=>{
    obs.disconnect();orbit.dispose();key.shadow.dispose();
    world.traverse(q=>{q.geometry?.dispose();q.material?.map?.dispose();q.material?.dispose()});
    renderer.dispose();
  },{once:true});
  view();size();
  function paint(s,force){
    latest=[s,force];
    for(let i=1;i<16;i++){
      const a=48+i*4;
      bodies[i].position.fromArray(s.pose,3*i);
      bodies[i].quaternion.set(s.pose[a+1],s.pose[a+2],s.pose[a+3],s.pose[a]);
    }
    target.set(s.x+.021,s.y,select.value==='feet'?.051:.134);
    camera.position.sub(orbit.target).add(target);orbit.target.copy(target);
    key.target.position.copy(target);key.position.set(.4,-.6,.9).add(target);
    for(const [i,k] of [[6,0],[15,1]]){
      const disk=disks[k];disk.position.copy(bodies[i].position);disk.position.z=.0005;
      disk.material.opacity=Math.min(1,s.feet[k]/4);
    }
    arrow.visible=!!force;
    if(force){
      arrow.position.copy(bodies[1].position);arrow.position.y-=Math.sign(force)*.155;
      arrow.setDirection(new T.Vector3(0,Math.sign(force),0));
    }
    orbit.update();draw();
  }
  return paint;
}
