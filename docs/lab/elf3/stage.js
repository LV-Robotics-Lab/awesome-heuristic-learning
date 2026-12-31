import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {studioLights} from '../g1flip/appearance.js';
import {platform} from '../g1flip/floor.js';

// The studio uses Y up. Use the same cyclic basis change for each geometry,
// body and physical push. MuJoCo (x,y,z) becomes Three.js (y,z,x).
const basis=new T.Matrix4().set(0,1,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,1);
const up=new T.Vector3(0,1,0);
function elf3({bodies:names,shapes}){
  const bodies=names.map(name=>Object.assign(new T.Group(),{name,bounds:new T.Box3()}));
  const paints=new Map();
  for(const {id,body,type,p,q,size,color} of shapes){
    // A MuJoCo capsule runs along local Z. Three's length excludes the caps.
    const geom=type===3?new T.CapsuleGeometry(size[0],2*size[1],9,24).rotateX(Math.PI/2):
      type===2?new T.SphereGeometry(size[0],24,16):new T.BoxGeometry(...size.map(s=>s*2));
    const xf=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(q[1],q[2],q[3],q[0]));
    xf.setPosition(...p);
    geom.applyMatrix4(xf).applyMatrix4(basis);
    geom.computeBoundingBox();
    const key=color.join(',');
    if(!paints.has(key)){
      const tint=new T.Color().setRGB(color[0],color[1],color[2],T.SRGBColorSpace);
      const lamp=color[1]>.8&&color[0]<.2;
      paints.set(key,new T.MeshPhysicalMaterial({color:tint,roughness:color[0]>.8?.38:.3,
        metalness:color[0]>.8?.23:.44,clearcoat:.19,emissive:tint,emissiveIntensity:lamp?.7:.015}));
    }
    const mesh=new T.Mesh(geom,paints.get(key));
    mesh.name='geom-'+id;mesh.castShadow=true;mesh.receiveShadow=true;
    if(type===2)mesh.sphere={radius:size[0],centre:new T.Vector3()};
    bodies[body].add(mesh);bodies[body].bounds.union(geom.boundingBox);
  }
  return bodies;
}

function contactDiscs(scene){
  // 14 foot capsules can each generate up to two plane contacts.
  const shape=new T.RingGeometry(.032,.045,24).rotateX(-Math.PI/2);
  const ink=new T.MeshBasicMaterial({color:0xff9148,transparent:true,opacity:.9});
  const dots=Array.from({length:28},()=>new T.Mesh(shape,ink));
  scene.add(...dots);
  return points=>dots.forEach((dot,i)=>{
    dot.visible=!!points[i];
    if(dot.visible)dot.position.set(points[i][2],.001,points[i][1]);
  });
}

function arrow(scene){
  const shape=new T.Group(),paint=new T.MeshBasicMaterial({color:0xff9a4d});
  const line=new T.Mesh(new T.CylinderGeometry(.016,.016,.64,12),paint);
  const tip=new T.Mesh(new T.ConeGeometry(.073,.22,18),paint);
  line.position.y=.32;tip.position.y=.75;
  shape.add(line,tip);scene.add(shape);
  return (pelvis,[x,y])=>{
    const delta=new T.Vector3(y,0,x);
    shape.visible=delta.lengthSq()>0;
    if(!shape.visible)return;
    // Viewer convention, 6 mm per newton in the actual world direction.
    const length=.006*delta.length();
    delta.normalize();
    shape.scale.set(1,length/.86,1);
    shape.quaternion.setFromUnitVectors(up,delta);
    shape.position.copy(pelvis).addScaledVector(delta,-length-.10);
  };
}

export function studio(view,_id,initial){
  const scene=new T.Scene(),bodies=elf3(initial.elfModel);
  const pelvis=bodies.find(b=>b.name==='waist_z_link');
  // Some intersecting joint axes have two differently coloured spheres at
  // exactly the same centre and radius. Draw the later surface once. Keep
  // both of their bodies, all collision primitives and their poses intact.
  const balls=bodies.flatMap(b=>b.children.filter(m=>m.sphere));
  function coincident(){
    for(let i=balls.length-1;i>=0;i--){
      const m=balls[i],s=m.sphere;
      m.geometry.boundingBox.getCenter(s.centre).applyMatrix4(m.parent.matrix);
      m.visible=true;
      for(let j=i+1;j<balls.length;j++){
        const other=balls[j].sphere;
        if(other.radius===s.radius&&other.centre.distanceToSquared(s.centre)<1e-12)m.visible=false;
      }
    }
  }
  scene.add(...bodies);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;canvas.className='robot-view';
  const camera=new T.PerspectiveCamera(34,1,.035,72);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.65;controls.maxDistance=11;
  controls.maxPolarAngle=Math.PI/2-.02;
  const light=studioLights(scene,renderer);
  platform(scene,renderer,bodies,{slope:0,finish:'studio'})(0);
  // The plane is infinite in physics. Centre the visual tile in metre steps
  // on long keyboard runs so that its grid stays fixed in world coordinates.
  let deck;
  scene.traverse(o=>{if(o.geometry?.type==='PlaneGeometry'&&o.receiveShadow)deck=o});
  const markers=contactDiscs(scene);
  const pushArrow=arrow(scene);
  const focus=new T.Vector3(),bounds=new T.Box3(),tmp=new T.Box3(),orient=new T.Matrix4();
  const ray=new T.Vector3(),right=new T.Vector3(),vertical=new T.Vector3(),delta=new T.Vector3();
  let current=initial,manual=false,updating=false;
  function fit(){
    const width=camera.aspect;
    ray.set(-1,.33,.74).normalize();
    right.crossVectors(up,ray).normalize();vertical.crossVectors(ray,right);
    const tan=Math.tan(T.MathUtils.degToRad(camera.fov*.5));
    let distance=Math.max(1.01,.67/width)/tan;
    for(const b of bodies){
      if(!b.children.length)continue;
      const {min,max}=b.bounds;
      for(let i=0;i<8;i++){
        delta.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z);
        delta.applyQuaternion(b.quaternion).add(b.position).sub(focus);
        const x=Math.abs(delta.dot(right))/(width*.87),y=Math.abs(delta.dot(vertical))/.79;
        distance=Math.max(distance,delta.dot(ray)+Math.max(x,y)/tan);
      }
    }
    camera.position.copy(ray).multiplyScalar(distance).add(focus);
  }
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(!updating)render()});
  function pose(frame){
    current=frame;
    const {pos,rot,elf:r}=frame;
    if(pos.length!==3*bodies.length||rot.length!==9*bodies.length)throw Error('Incomplete ELF3 pose');
    bounds.makeEmpty();
    for(let i=1;i<bodies.length;i++){
      const j=i*3,k=i*9,b=bodies[i];
      b.position.set(pos[j+1],pos[j+2],pos[j]);
      orient.set(rot[k+4],rot[k+5],rot[k+3],0,rot[k+7],rot[k+8],rot[k+6],0,
        rot[k+1],rot[k+2],rot[k],0,0,0,0,1);
      b.quaternion.setFromRotationMatrix(orient).normalize();
      b.updateMatrix();
      bounds.union(tmp.copy(b.bounds).applyMatrix4(b.matrix));
    }
    coincident();
    deck.position.set(Math.round(pelvis.position.x),0,Math.round(pelvis.position.z));
    markers(r.touch);pushArrow(pelvis.position,r.force);
    bounds.getCenter(focus);
    focus.x=pelvis.position.x;
    focus.z=pelvis.position.z;
    focus.y+=.022;
    light(focus);
    if(manual)camera.position.sub(controls.target).add(focus);
    else fit();
    controls.target.copy(focus);
    updating=true;controls.update();updating=false;render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();pose(current);
  }
  function home(){manual=false;pose(current)}
  const observer=new ResizeObserver(resize);
  function destroy(){
    observer.disconnect();controls.dispose();
    const resources=new Set([scene.environment]);
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.material)resources.add(o.material);
      if(o.material?.map)resources.add(o.material.map);
      if(o.shadow)resources.add(o.shadow);
    });
    for(const r of resources)r?.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  view.replaceChildren(canvas);observer.observe(view);resize();
  return {pose,home,destroy};
}
