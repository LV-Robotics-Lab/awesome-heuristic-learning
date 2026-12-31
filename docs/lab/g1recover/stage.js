import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {studioLights} from '../g1flip/appearance.js';
import {platform} from '../g1flip/floor.js';

// The studio uses Y up. Use the same cyclic basis change for each geometry,
// body and physical push. MuJoCo (x,y,z) becomes Three.js (y,z,x).
const basis=new T.Matrix4().set(0,1,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,1);
const up=new T.Vector3(0,1,0);
function unitree({parts,shapes}){
  const bodies=parts.map(name=>Object.assign(new T.Group(),{name,bounds:new T.Box3()}));
  const ceramic=new T.MeshStandardMaterial({color:0xd6dee4,metalness:.32,roughness:.34});
  const metal=new T.MeshStandardMaterial({color:0x8c9ca8,metalness:.64,roughness:.36});
  const motor=new T.MeshStandardMaterial({color:0x242c32,metalness:.36,roughness:.39});
  const rubber=new T.MeshStandardMaterial({color:0x111619,metalness:.035,roughness:.74});
  const visor=new T.MeshPhysicalMaterial({color:0x111d27,metalness:.62,roughness:.19,clearcoat:.5});
  for(const {body,name,p,q,color,points,faces} of shapes){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(points,3));
    g.setIndex(new T.BufferAttribute(faces,1));
    const xf=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(q[1],q[2],q[3],q[0]));
    xf.setPosition(...p);
    g.applyMatrix4(xf).applyMatrix4(basis);
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    const material=name==='head_link'?visor:/ankle_roll|rubber_hand/.test(name)?rubber:
      /wrist|waist_yaw/.test(name)?metal:color[0]<.5?motor:ceramic;
    const mesh=new T.Mesh(g,material);
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    bodies[body].add(mesh);bodies[body].bounds.union(g.boundingBox);
  }
  return bodies;
}

function arrow(scene){
  const shape=new T.Group(),paint=new T.MeshBasicMaterial({color:0xff9a4d});
  const line=new T.Mesh(new T.CylinderGeometry(.016,.016,.64,12),paint);
  const tip=new T.Mesh(new T.ConeGeometry(.073,.22,18),paint);
  line.position.y=.32;tip.position.y=.75;
  shape.add(line,tip);scene.add(shape);
  return (pelvis,push)=>{
    shape.visible=!!push;
    if(!push)return;
    const [x,y]=push.delta;
    const delta=new T.Vector3(y,0,x);
    const size=.25+.25*delta.length();
    delta.normalize();
    shape.scale.set(1,size,1);
    shape.quaternion.setFromUnitVectors(up,delta);
    shape.position.copy(pelvis).addScaledVector(delta,-size-.13);
    shape.position.y+=.10;
  };
}

export function studio(view,_id,initial){
  const {mode}=initial.recovery;
  const scene=new T.Scene(),bodies=unitree(initial.g1mesh);
  scene.add(...bodies);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;canvas.className='robot-view';
  const camera=new T.PerspectiveCamera(34,1,.035,72);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.65;controls.maxDistance=11;
  controls.maxPolarAngle=Math.PI/2-.02;
  const light=studioLights(scene,renderer);
  const markers=platform(scene,renderer,bodies,{slope:0,finish:'studio'});
  // The standalone run travels almost 19 m. Extend the drawn floor without
  // changing the metre grid or the infinite physical ground plane.
  scene.traverse(o=>{
    if(o.geometry?.type==='PlaneGeometry'&&o.receiveShadow){
      o.geometry.scale(2.5,1,2.5);o.material.map.repeat.set(100,100);
    }
  });
  if(mode==='push'||mode==='omni'){
    for(const [x,w,d,color] of [[3,8,.06,0x3eaccf],[0,.06,6,0xe88543]]){
      const strip=new T.Mesh(new T.BoxGeometry(d,.002,w),new T.MeshStandardMaterial({
        color,transparent:true,opacity:.8,roughness:.75
      }));
      strip.position.set(0,.001,x);
      strip.receiveShadow=true;scene.add(strip);
    }
  }
  const pushArrow=arrow(scene);
  const focus=new T.Vector3(),bounds=new T.Box3(),tmp=new T.Box3(),orient=new T.Matrix4();
  const ray=new T.Vector3(),right=new T.Vector3(),vertical=new T.Vector3(),delta=new T.Vector3();
  let current=initial,manual=false,updating=false;
  function fit(){
    const width=camera.aspect,fall=T.MathUtils.clamp((1.10-bounds.max.y)/.78,0,1);
    const facing=mode==='supine'?-1:1;
    if(mode==='dance')ray.set(-.29,.18,1).normalize();
    else ray.set(-1,.29+.48*fall,facing*(mode==='prone'?.82:.61)).normalize();
    right.crossVectors(up,ray).normalize();vertical.crossVectors(ray,right);
    const tan=Math.tan(T.MathUtils.degToRad(camera.fov*.5));
    // Enclose all visible body boxes in the usable space even while lying
    // flat on a small screen. This changes only the camera, never the pose.
    let distance=Math.max(.946-.28*fall,(.66+.1*fall)/width)/tan;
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
    const {pos,rot,recovery:r}=frame;
    if(pos.length!==3*bodies.length||rot.length!==9*bodies.length)throw Error('Incomplete G1 pose');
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
    markers(r.mask);pushArrow(bodies[1].position,r.push);
    bounds.getCenter(focus);
    const standing=T.MathUtils.clamp((bounds.max.y-.65)/.52,0,1);
    focus.x=T.MathUtils.lerp(focus.x,bodies[1].position.x,standing);
    focus.z=T.MathUtils.lerp(focus.z,bodies[1].position.z,standing);
    focus.y=Math.max(.17,focus.y)+.022;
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
