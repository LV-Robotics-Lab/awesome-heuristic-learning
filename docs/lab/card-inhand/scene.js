import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// Decode the shared indexed studio mesh into joints. Position = signed short
// mm/64, surface normal = three normalized bytes, followed by link and finish.
function bodies(scene,{vertices,indices,ranges,colors}){
  const dv=new DataView(vertices.buffer,vertices.byteOffset,vertices.length);
  const ids=new Uint16Array(indices.buffer,indices.byteOffset,indices.length/2);
  const groups=new Map(),palette=colors.map(rgb=>new T.Color().setRGB(...rgb.slice(0,3).map(x=>x/255),T.SRGBColorSpace));
  for(let slot=-1;slot<12;slot++){
    const lo=slot<0?0:ranges[slot],hi=ranges[slot+1];
    for(let i=lo;i<hi;i++){
      const idx=ids[i],base=idx*12,link=vertices[base+9],key=slot*32+link;
      if(!groups.has(key))groups.set(key,{link,slot,lookup:new Map(),xyz:[],norm:[],rgb:[],ids:[]});
      const group=groups.get(key);
      if(!group.lookup.has(idx)){
        group.lookup.set(idx,group.lookup.size);
        for(let k=0;k<3;k++){
          group.xyz.push(dv.getInt16(base+2*k,true)/64);
          group.norm.push(dv.getInt8(base+6+k)/127);
        }
        const color=palette[vertices[base+10]];
        group.rgb.push(color.r,color.g,color.b);
      }
      group.ids.push(group.lookup.get(idx));
    }
  }
  const out=[];
  for(const g of groups.values()){
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(g.xyz,3));
    geom.setAttribute('normal',new T.Float32BufferAttribute(g.norm,3));
    geom.setAttribute('color',new T.Float32BufferAttribute(g.rgb,3));
    geom.setIndex(g.ids);
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:g.slot<0?.24:.11,roughness:.43});
    const mesh=new T.Mesh(geom,mat);
    mesh.userData={slot:g.slot,link:g.link};
    scene.add(mesh);
    out.push(mesh);
  }
  return out;
}

export function studio(element,assets,signal,tap){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,1,2400);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const canvas=renderer.domElement;
  element.prepend(canvas);
  const meshes=bodies(scene,assets);
  const light=(x,y,z,strength,color)=>{
    const sun=new T.DirectionalLight(color,strength);
    sun.position.set(x,y,z);
    scene.add(sun);
  };
  scene.add(new T.HemisphereLight(0xeef7ff,0x92a8bf,1.73));
  light(-3,-2,6,2.9,0xfff3db);
  light(4,5,3,3,0xbcdfff);
  light(3,-3,2,1.5,0xfff7ed);
  const center=new T.Vector3(11,-6,104);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;
  orbit.minDistance=260;
  orbit.maxDistance=1180;
  orbit.maxPolarAngle=Math.PI*.76;
  const draw=()=>renderer.render(scene,camera);
  orbit.addEventListener('change',draw);
  function home(){
    camera.position.copy(center).add(new T.Vector3(
      Math.sin(1.04)*Math.cos(.62),-Math.cos(1.04)*Math.cos(.62),Math.sin(.62)).multiplyScalar(569));
    orbit.target.copy(center);
    orbit.update();
  }
  home();
  const observer=new ResizeObserver(()=>{
    const w=element.clientWidth,h=element.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(.27*Math.max(1,h/w)));
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  });
  observer.observe(element);
  const ray=new T.Raycaster();
  let press;
  canvas.addEventListener('pointerdown',e=>{press=[e.clientX,e.clientY,e.pointerId]},{signal});
  canvas.addEventListener('pointercancel',()=>{press=null},{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!press||e.pointerId!==press[2]||Math.hypot(e.clientX-press[0],e.clientY-press[1])>5)return;
    press=null;
    const r=canvas.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    ray.setFromCamera(new T.Vector2(2*x-1,1-2*y),camera);
    const hit=ray.intersectObjects(meshes.filter(m=>m.visible),false)[0];
    if(!hit)return;
    const forward=camera.getWorldDirection(new T.Vector3());
    const direction=ray.ray.direction.clone().divideScalar(ray.ray.direction.dot(forward));
    tap({body:hit.object.userData.link,point:hit.point.toArray(),direction:direction.toArray(),side:x<.5?1:-1});
  },{signal});
  function paint(state){
    for(const mesh of meshes){
      const {link,slot}=mesh.userData;
      mesh.visible=slot<0||slot===state.index;
      if(!mesh.visible)continue;
      mesh.position.fromArray(state.pos,3*link).multiplyScalar(1000);
      const q=state.rot,i=4*link;
      mesh.quaternion.set(q[i+1],q[i+2],q[i+3],q[i]);
    }
    draw();
  }
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();
    meshes.forEach(m=>{m.geometry.dispose();m.material.dispose()});
    renderer.dispose();canvas.remove();
  },{once:true});
  return {home,paint};
}
