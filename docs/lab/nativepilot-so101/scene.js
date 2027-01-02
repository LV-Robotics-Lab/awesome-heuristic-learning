import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

export function studio(canvas,{n,parts,meshes},signal){
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  scene.background=new T.Color(0x18262f);
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const cam=new T.PerspectiveCamera(34,1,.005,5);
  cam.up.set(0,0,1);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enablePan=false;orbit.maxPolarAngle=1.5;orbit.minDistance=.07;orbit.maxDistance=1.8;
  const key=new T.DirectionalLight(0xfff3dc,2.65),rim=new T.DirectionalLight(0xbad4fa,1.7);
  key.position.set(.67,-.38,1.17);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.67,right:.67,top:.67,bottom:-.67,near:.3,far:2.5});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00008;key.shadow.normalBias=.00035;
  rim.position.set(-.3,.5,.91);
  scene.add(key,rim,new T.HemisphereLight(0xf2f7fa,0x8d999f,1.65));
  const groups=Array.from({length:n},()=>new T.Group());scene.add(...groups);
  const shapes=meshes.map(({p,faces})=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));
    g.setIndex(new T.BufferAttribute(new Uint32Array(faces),1));g.computeVertexNormals();
    return g;
  });
  for(const {type,mesh,body,size,p,q,rgba} of parts){
    const geometry=type===7?shapes[mesh]:type===6?new T.BoxGeometry(...size.map(x=>2*x)):new T.PlaneGeometry(5,5);
    const color=type===0?0x1c2e36:new T.Color().setRGB(...rgba.slice(0,3),T.SRGBColorSpace);
    const item=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:type===7?.42:.69,metalness:.11}));
    item.castShadow=type!==0;item.receiveShadow=true;
    item.position.fromArray(p);item.quaternion.set(q[1],q[2],q[3],q[0]);groups[body].add(item);
  }
  const grid=new T.GridHelper(5,100,0x657481,0x657481);
  grid.rotation.x=Math.PI/2;grid.position.z=-.0248;
  grid.material.transparent=true;grid.material.opacity=.32;
  scene.add(grid);
  const ring=(r,t,color)=>new T.Mesh(new T.TorusGeometry(r,t,8,64),new T.MeshBasicMaterial({color}));
  const target=ring(.022,.0015,0x7effa9),command=ring(.009,.0011,0xffedbb);
  const area=new T.Mesh(new T.CircleGeometry(.022,64),new T.MeshBasicMaterial({color:0x48ce8a,transparent:true,opacity:.43}));
  const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffefaa}));
  scene.add(target,area,command,line);
  const points=new T.BufferAttribute(new Float32Array(6),3);
  line.geometry.setAttribute('position',points);line.frustumCulled=false;
  let mode='arm';
  const render=()=>renderer.render(scene,cam);
  function home(){
    const top=mode==='top',close=mode==='grip';
    orbit.target.set(close?.237:.173,0,top?.08:close?.053:.115);
    const d=close?[.48,-.067,.226]:top?[.02,0,.94]:[.49,.67,.49];
    cam.position.set(...d).multiplyScalar(Math.max(1,1.14/cam.aspect)).add(orbit.target);
    orbit.update();render();
  }
  function update(e,view){
    const {pose,pick,goal}=e;
    groups.forEach((group,i)=>{
      group.position.fromArray(pose.xyz,3*i);
      const q=pose.quat,k=4*i;
      group.quaternion.set(q[k+1],q[k+2],q[k+3],q[k]);
    });
    target.position.set(...pick.target,.002);area.position.set(...pick.target,.0005);
    line.visible=command.visible=!!goal&&e.pos<23;
    if(line.visible){
      command.position.fromArray(goal);
      points.setXYZ(0,...pose.tip);points.setXYZ(1,...goal.slice(0,3));points.needsUpdate=true;
    }
    if(view!==mode){mode=view;home()}else render();
  }
  orbit.addEventListener('change',render);
  const observer=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);home();
  });
  observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    key.shadow.dispose();renderer.dispose();
  },{once:true});
  return {home,update};
}
