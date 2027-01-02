import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {vehicle} from '../drone/vehicle.js';
import {circuit} from '../drone/circuit.js';
import {levels} from './levels.js';
import {model} from './engine.js';
const v=(...args)=>new T.Vector3(...args);

export async function sceneView(canvas,signal){
  const scene=new T.Scene();
  scene.background=new T.Color(0x162a36);
  scene.fog=new T.FogExp2(0x162a36,.16);
  const pose=await vehicle(scene,signal);
  signal.throwIfAborted();
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  const camera=new T.PerspectiveCamera(53,1,.005,20);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=.09;orbit.maxDistance=9;
  orbit.maxPolarAngle=Math.PI*.49;
  const key=new T.DirectionalLight(0xfff2e8,2.5);
  const fill=new T.DirectionalLight(0xc8eaff,1.9);
  key.position.set(-2,-2,4);fill.position.set(1,2,1.5);
  scene.add(key,fill,new T.HemisphereLight(0xf4fbff,0x879ca8,1.7));
  const course=circuit(scene,model);
  function line(material){
    const obj=new T.Line(new T.BufferGeometry(),material);
    obj.frustumCulled=false;scene.add(obj);
    return points=>{
      obj.visible=!!points.length;
      if(!obj.visible)return;
      obj.geometry.dispose();
      obj.geometry=new T.BufferGeometry();
      obj.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      obj.computeLineDistances();
    };
  }
  const preview=line(new T.LineBasicMaterial({color:0xff9243,fog:false}));
  const history=line(new T.LineDashedMaterial({color:0xffffff,dashSize:.027,gapSize:.018,fog:false}));
  const marker=new T.Mesh(new T.SphereGeometry(.014,16,12),new T.MeshBasicMaterial({color:0xff9243}));
  const radius=new T.Mesh(new T.RingGeometry(.696,.704,90),new T.MeshBasicMaterial({color:0xa4dcea,side:T.DoubleSide,transparent:true,opacity:.58}));
  scene.add(marker,radius);
  let event,mode,enable,drag=false,moving=false;
  function render(){
    if(!event||moving)return;
    course.visibility(camera,event.snapshot,mode);renderer.render(scene,camera);
  }
  function update(e,view,paths){
    if(!e)return;
    if(mode!==view)drag=false;
    event=e;mode=view;enable=paths;
    const s=e.snapshot,p=v().fromArray(s.pose),layout=levels.starts[e.seed];
    pose(s);course.pose(s,layout);
    preview(paths?e.path:[]);history(paths&&e.changed?e.old:[]);
    marker.visible=paths&&e.path.length>=39;if(marker.visible)marker.position.fromArray(e.path,36);
    radius.visible=paths&&mode==='course';radius.position.set(p.x,p.y,-.017);
    moving=true;
    const scale=Math.max(1,1.33/camera.aspect);
    scene.fog.density=mode==='course'?.07:.16;
    orbit.enabled=mode!=='fpv';
    camera.fov=orbit.enabled?51:84;camera.updateProjectionMatrix();
    camera.up.set(0,0,1);
    if(mode==='fpv'){
      const orientation=new T.Quaternion().fromArray(s.quat).normalize();
      camera.position.copy(p).add(v(.069,0,.018).applyQuaternion(orientation));
      camera.quaternion.copy(orientation).multiply(new T.Quaternion().set(.5,-.5,-.5,.5));
    }else{
      const target=p.clone(),eye=v();
      if(mode==='course'){
        target.set(.03,0,.75);eye.set(3.4,-1.6,2.5);
      }else if(mode==='detail'){
        eye.set(-.153,-.116,.085);
      }else{
        const a=v().fromArray(s.trail,Math.max(0,s.trail.length-27));
        const dir=s.trail.length?p.clone().sub(a):v();
        dir.z=0;
        if(dir.length()<.03)dir.set(model.nominal[0]-layout.pos[0],model.nominal[1]-layout.pos[1],0);
        dir.normalize();
        target.addScaledVector(dir,.09);
        const low=T.MathUtils.clamp((.53-p.z)/.53,0,1);
        target.z+=.055+.055*low+T.MathUtils.clamp(.03*s.vel[2],-.07,.095);
        eye.copy(dir).multiplyScalar(-.56).addScaledVector(v(dir.y,-dir.x,0),.18-.13*low);
        eye.z=Math.max(.04,.23-.18*low-T.MathUtils.clamp(s.vel[2]*.08,-.11,.095));
      }
      if(drag)camera.position.add(target.clone().sub(orbit.target));
      else camera.position.copy(target).addScaledVector(eye,scale);
      orbit.target.copy(target);camera.lookAt(target);orbit.update();
    }
    moving=false;render();
  }
  orbit.addEventListener('start',()=>drag=true);orbit.addEventListener('change',render);
  const obs=new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;update(event,mode,enable);
  });
  obs.observe(canvas);
  signal.addEventListener('abort',()=>{
    obs.disconnect();orbit.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose?.()});
    renderer.dispose();
  },{once:true});
  return {update,home(){drag=false;update(event,mode,enable)}};
}
