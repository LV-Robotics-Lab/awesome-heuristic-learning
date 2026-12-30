// Every solid is attached to its actual MuJoCo geom. Decorative grid and
// translucent success region are display aids and never enter the simulation.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function geometry(shape,meshes){
  const [a,b,c]=shape.size;
  switch(shape.type){
    case 2:return new T.SphereGeometry(a,48,32);
    case 3:return new T.CapsuleGeometry(a,b*2,12,40).rotateX(Math.PI/2);
    case 5:return new T.CylinderGeometry(a,a,b*2,48).rotateX(Math.PI/2);
    case 6:return new T.BoxGeometry(2*a,2*b,2*c);
    case 7:{
      const {v,f}=meshes[shape.mesh],g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(v,3));
      g.setIndex(new T.BufferAttribute(f,1));
      g.computeVertexNormals();
      return g;
    }
    default:throw Error('Unsupported Adroit geom '+shape.type);
  }
}

function finish({name,body,type,size}){
  const surface=(color,roughness=.53,metalness=.05)=>new T.MeshStandardMaterial({color,roughness,metalness});
  if(body==='table')return surface(type===6?0x314044:0x1c3032,.86);
  if(body==='nail_board')return surface(0xc6834b,.78);
  if(body==='nail')return surface(size[0]>.02?0xf5f5dc:0x9fbac6,.29,.40);
  if(body==='Object'){
    if(name==='sphere'||name==='handle')return surface(0xff540f,.39);
    return surface(name==='neck'?0xa5bac0:0x80b7ca,.3,.45);
  }
  if(/knuckle|wrist|distal/.test(name))return surface(0x354954,.45,.25);
  if(/middle/.test(name))return surface(0xc5d1d4,.43,.18);
  return surface(0xf3efe6,.37,.13);
}

function target(scene,center,ball){
  const marker=new T.Group(),r=ball?.10:.01;
  marker.position.fromArray(center);scene.add(marker);
  const faint=new T.MeshBasicMaterial({color:0x54f5be,transparent:true,opacity:ball?.09:.3,depthWrite:false});
  const edge=new T.MeshBasicMaterial({color:0x68edbc,transparent:true,opacity:.68,depthWrite:false});
  marker.add(new T.Mesh(new T.SphereGeometry(r,48,32),faint));
  for(const [x,y] of [[0,0],[Math.PI/2,0],[0,Math.PI/2]]){
    const ring=new T.Mesh(new T.TorusGeometry(r,ball?.00072:.00065,6,80),edge);
    ring.rotation.set(x,y,0);marker.add(ring);
  }
  if(ball){
    const pin=new T.Mesh(new T.SphereGeometry(.0035,18,12),new T.MeshBasicMaterial({color:0x8dfbd0}));
    marker.add(pin);
    const stem=new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,-r),new T.Vector3(0,0,-center[2]+.0006)]);
    const line=new T.Line(stem,new T.LineDashedMaterial({color:0x80eda7,dashSize:.008,gapSize:.006,transparent:true,opacity:.55}));
    line.computeLineDistances();marker.add(line);
    const foot=new T.Mesh(new T.TorusGeometry(.028,.0007,6,48),edge);
    foot.position.z=-center[2]+.0006;marker.add(foot);
  }
  return ok=>{faint.opacity=ok?.19:ball?.09:.3;edge.opacity=ok?.97:.68};
}

export function adroitStage(view,initial){
  const {ball,goal}=initial.camera;
  const scene=new T.Scene();
  scene.background=new T.Color(0x192324);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.PerspectiveCamera(ball?36:33,1,.005,8);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.14;controls.maxDistance=2.25;
  controls.maxPolarAngle=Math.PI*.505;
  const objects=[],bounds=[];
  for(const shape of initial.shapes){
    if(!(shape.name.startsWith('V_')&&shape.type===7)&&
        !['Object','table','nail_board','nail'].includes(shape.body))continue;
    const mesh=new T.Mesh(geometry(shape,initial.meshes),finish(shape));
    mesh.name=shape.name||shape.body;
    mesh.matrixAutoUpdate=false;mesh.castShadow=shape.body!=='table';mesh.receiveShadow=true;
    scene.add(mesh);objects.push([shape.i,mesh]);
    if(shape.body!=='table')bounds.push(mesh);
  }
  const grid=new T.GridHelper(.899,18,0x899da0,0x819494);
  grid.rotation.x=Math.PI/2;grid.position.z=.00008;
  grid.material.opacity=.19;grid.material.transparent=true;grid.material.depthWrite=false;scene.add(grid);
  const mark=target(scene,goal,ball);
  scene.add(new T.HemisphereLight(0xfff9ee,0xacc9ed,1.53));
  const key=new T.DirectionalLight(0xfffbef,2.15);
  key.position.set(-.62,-.08,1.45);
  key.target.position.set(0,-.12,.05);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.57,right:.57,top:.57,bottom:-.57,near:.4,far:2.8});
  key.shadow.normalBias=.00085;key.shadow.bias=-.00022;
  scene.add(key,key.target);
  const fill=new T.DirectionalLight(0xddefff,1.15);
  fill.position.set(.28,.9,.24);scene.add(fill);
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('change',render);
  let manual=false;
  controls.addEventListener('start',()=>{manual=true});
  const anchors=[];
  function frameStart(){
    for(const mesh of bounds){
      mesh.geometry.computeBoundingBox();
      const {min,max}=mesh.geometry.boundingBox;
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
        anchors.push([new T.Vector3(x,y,z).applyMatrix4(mesh.matrix),0]);
    }
    // Reserve room above the target for the hand and the swing.
    if(ball){
      const [x,y,z]=goal;
      anchors.push([new T.Vector3(...goal),.103],[new T.Vector3(x,y-.09,z+.075),.07]);
    }else{
      anchors.push([new T.Vector3(.18,-.2,.27),.083],[new T.Vector3(.01,-.08,.295),.075]);
    }
  }
  function home(){
    manual=false;
    const aim=ball?[goal[0]*.25,goal[1]*.19-.1,goal[2]*.28+.069]:[-.017,-.153,.135];
    const dir=new T.Vector3(...(ball?[.79,.415,.37]:[-.59,.51,.38])).normalize();
    const right=new T.Vector3().crossVectors(camera.up,dir).normalize();
    const up=new T.Vector3().crossVectors(dir,right);
    const slope=Math.tan(camera.fov*Math.PI/360);
    controls.target.set(...aim);
    let distance=ball?.955:.88;
    for(const [point,r] of anchors){
      const p=point.clone().sub(controls.target);
      const horizontal=(Math.abs(p.dot(right))+1.13*r)/(slope*camera.aspect);
      const vertical=(Math.abs(p.dot(up))+1.07*r)/slope;
      distance=Math.max(distance,p.dot(dir)+1.13*Math.max(horizontal,vertical));
    }
    camera.position.copy(controls.target).addScaledVector(dir,distance);
    camera.lookAt(controls.target);controls.update();render();
  }
  function pose(frame){
    const R=frame.rot,p=frame.pos;
    for(const [i,o] of objects){
      const a=9*i,b=3*i;
      o.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      o.matrixWorldNeedsUpdate=true;
    }
    mark(frame.adroit.ok);render();
  }
  pose(initial);frameStart();
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(manual)render();else home();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(view);resize();
  return {pose,home,destroy(){
    observer.disconnect();controls.removeEventListener('change',render);controls.dispose();
    scene.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();o.material?.dispose()});
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
