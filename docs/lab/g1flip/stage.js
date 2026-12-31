import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {robot,studioLights} from './appearance.js';
import {platform} from './floor.js';

const ray=new T.Vector3(-.96,.225,.61).normalize();
const right=new T.Vector3(0,1,0).cross(ray).normalize();
const up=ray.clone().cross(right);

// A stable field of view across the tuck. Enlarge it only when the current
// body boxes exceed the frame, e.g. a fall or a narrow portrait viewport.
function fit(camera,bodies,target){
  const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
  let distance=Math.max(.945,.815/camera.aspect)/tan;
  const v=new T.Vector3();
  for(const body of bodies){
    const {min,max}=body.bounds;
    for(let i=0;i<8;i++){
      v.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z);
      v.applyQuaternion(body.quaternion).add(body.position).sub(target);
      const dx=Math.abs(v.dot(right))/(camera.aspect*.89);
      const dy=Math.abs(v.dot(up))/.90;
      distance=Math.max(distance,v.dot(ray)+Math.max(dx,dy)/tan);
    }
  }
  camera.position.copy(ray).multiplyScalar(distance).add(target);
}

export function flipStage(view,initial){
  const {glb,parts,ground,axes}=initial.g1flip;
  if(axes!=='three')throw new Error('G1 requires the Y-up physics record');
  const bodies=robot(glb,parts);
  const scene=new T.Scene();
  scene.add(...bodies);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  const camera=new T.PerspectiveCamera(35,1,.035,60);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  controls.minDistance=.68;controls.maxDistance=9;
  controls.maxPolarAngle=Math.PI/2-Math.abs(T.MathUtils.degToRad(ground.slope))-.012;
  const light=studioLights(scene,renderer);
  const contacts=platform(scene,renderer,bodies,ground);
  const incline=Math.tan(T.MathUtils.degToRad(ground.slope));
  const focus=new T.Vector3();
  let current=initial,manual=false,updating=false;
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(!updating)render()});
  function pose(frame){
    const {pose,com,contactMask}=frame.g1flip;
    if(pose.length!==7*bodies.length||com.length!==3)throw new Error('Incomplete G1 record');
    current=frame;
    // Absolute poses, no interpolation, IK, root offset or synthetic contacts.
    for(let i=0;i<bodies.length;i++){
      bodies[i].position.fromArray(pose,i*7);
      bodies[i].quaternion.fromArray(pose,i*7+3).normalize();
    }
    contacts(contactMask);
    const [x,y,z]=com;
    const groundY=z*incline;
    const lift=Math.max(0,y-groundY-.74);
    focus.set(x,groundY+.684+lift*.68,z-T.MathUtils.clamp(z*.45,-.28,.28));
    light(focus);
    if(manual)camera.position.sub(controls.target).add(focus);
    else fit(camera,bodies,focus);
    controls.target.copy(focus);
    updating=true;
    controls.update();
    updating=false;
    render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    pose(current);
  }
  function home(){manual=false;pose(current)}
  function destroy(){
    observer.disconnect();
    controls.dispose();
    const resources=new Set([scene.environment]);
    scene.traverse(obj=>{
      if(obj.geometry)resources.add(obj.geometry);
      if(obj.material)resources.add(obj.material);
      if(obj.material?.map)resources.add(obj.material.map);
      if(obj.shadow)resources.add(obj.shadow);
    });
    for(const item of resources)item.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  view.replaceChildren(canvas);
  const observer=new ResizeObserver(resize);
  observer.observe(view);
  resize();
  return {pose,home,destroy};
}
export function studio(view,_id,initial){return flipStage(view,initial)}
