import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// Each physical cubie has its own body. Build the 54 unbranded tiles once
// in those local frames and let the simulated body transforms move them.
function tileFace(){
  const s=new T.Shape(),a=.00832,r=.0016;
  s.moveTo(-a+r,-a);s.lineTo(a-r,-a);s.quadraticCurveTo(a,-a,a,-a+r);
  s.lineTo(a,a-r);s.quadraticCurveTo(a,a,a-r,a);
  s.lineTo(-a+r,a);s.quadraticCurveTo(-a,a,-a,a-r);
  s.lineTo(-a,-a+r);s.quadraticCurveTo(-a,-a,-a+r,-a);
  return new T.ExtrudeGeometry(s,{depth:.00012,bevelSize:.00018,bevelThickness:.00012,bevelSegments:2,curveSegments:4});
}
const setQ=(obj,q,i=0)=>obj.quaternion.set(q[i+1],q[i+2],q[i+3],q[i]).normalize();
export function stage(host,signal){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.003,2);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  host.append(renderer.domElement);
  const orbit=new OrbitControls(camera,renderer.domElement),groups=new Map();
  orbit.minDistance=.11;orbit.maxDistance=.94;
  const draw=()=>renderer.render(scene,camera);
  orbit.addEventListener('change',draw);
  function focus(){
    const dist=camera.aspect<1?.455:.383;
    orbit.target.set(0,0,0);camera.position.set(.08,-.88,.47).normalize().multiplyScalar(dist);
    orbit.update();draw();
  }
  const resize=()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw();
  };
  const ro=new ResizeObserver(resize);ro.observe(host);resize();
  scene.add(new T.HemisphereLight(0xf5fbff,0x596677,1.6));
  for(const [x,y,z,color,power] of [[.5,-.3,1,0xfff3df,2.2],[-1,-.6,.45,0xccedff,1.35],[0,1,.6,0xbad6ff,2.0]]){
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }
  const force=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),.08,0xff732f);
  force.visible=false;scene.add(force);
  const solid=(color,m=.05,r=.5)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r});
  const dark=solid(0x475464,.35,.38),trim=solid(0xcedfe2,.33,.25),shell=solid(0x12161c);
  const palette=[0xff502e,0x3cbad5,0x69df91,0x9861fc,0xffd24d,0xfff6df].map(c=>solid(c,.03,.39));
  function group(id){
    if(!groups.has(id)){const g=new T.Group();groups.set(id,g);scene.add(g)}
    return groups.get(id);
  }
  function init({parts,pieces,homes,core}){
    for(const {body,points,faces,white,position,rotation} of parts){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(points,3));geo.setIndex(new T.BufferAttribute(faces,1));
      geo.computeVertexNormals();
      const piece=new T.Mesh(geo,white?trim:dark);
      piece.position.fromArray(position);setQ(piece,rotation);
      group(body).add(piece);
    }
    const box=new T.BoxGeometry(.01864,.01864,.01864),tile=tileFace();
    group(core).add(new T.Mesh(box,shell));
    pieces.forEach((id,i)=>{
      const g=group(id),base=new T.Mesh(box,shell),h=homes[i];
      base.position.fromArray(h).multiplyScalar(.01912);
      g.add(base);
      h.forEach((sign,axis)=>{
        if(!sign)return;
        const unit=new T.Vector3().setComponent(axis,sign),face=new T.Mesh(tile,palette[axis*2+(sign<0)]);
        face.position.copy(base.position).addScaledVector(unit,.00934);
        face.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),unit);
        g.add(face);
      });
    });
    scene.visible=false;focus();
  }
  function show(frame){
    scene.visible=!!frame;
    if(frame){
      const {p,r}=frame.pose;
      groups.forEach((g,id)=>{g.position.fromArray(p,3*id);setQ(g,r,4*id)});
      const dir=new T.Vector3(...frame.force),power=dir.length();
      force.visible=power>0;
      if(power){
        force.setDirection(dir.normalize());force.setLength(.048+.016*power,.014,.011);
        force.position.set(0,0,0).addScaledVector(dir,-.093-.016*power);
      }
    }
    draw();
  }
  signal.addEventListener('abort',()=>{
    ro.disconnect();orbit.dispose();scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  },{once:true});
  return {init,show,focus};
}
