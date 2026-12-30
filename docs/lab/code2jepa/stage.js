import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {assemble} from './parts.js';

const v=(...a)=>new T.Vector3(...a);
function lights(scene){
  const sun=new T.DirectionalLight(0xfff7ed,2.15);
  sun.position.set(-.49,-.58,1.87);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-.39,right:.39,top:.39,bottom:-.39,near:.1,far:3});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias=.00033;sun.shadow.bias=-.000055;sun.shadow.radius=2;
  const rim=new T.DirectionalLight(0xb3ccff,1.15);rim.position.set(.58,.7,.65);
  scene.add(sun,rim,new T.HemisphereLight(0xf1f5ff,0xa8b8c6,1.45));
}

export function contactStage(view,initial){
  const {cell}=initial;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.002,12);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';view.replaceChildren(canvas);
  camera.up.set(0,0,1);camera.position.set(.1,-.68,.72);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.104;controls.maxDistance=2.5;
  controls.maxPolarAngle=1.51;controls.enablePan=false;
  const nodes={};
  for(const name of Object.keys(cell.ids)){
    const node=nodes[name]=new T.Group();
    node.matrixAutoUpdate=false;scene.add(node);
  }
  lights(scene);
  const decorate=assemble(scene,cell,nodes);
  let current=initial,manual=false,aiming=false,mode='auto';
  const {task}=cell;
  const tune=task==='cube'?[.23,-.302,.223,1.11]:
    task==='bud'?[.065,-.302,.315,1.51]:task==='marker'?[.054,-.508,.520,1.40]:[.012,-.354,.669,1.38];
  const point=frame=>task==='cube'?v().fromArray(frame.pos,cell.ids.core*3):
    task==='bud'?v(0,-.095,.064):task==='marker'?v(0,-.026,.115):v(0,-.026,.027);
  const render=()=>renderer.render(scene,camera);
  function pose(frame){
    current=frame;
    const {pos,rot}=frame;
    for(const [name,i] of Object.entries(cell.ids)){
      const b=i*9,k=i*3,node=nodes[name];
      node.matrix.set(rot[b],rot[b+1],rot[b+2],pos[k],rot[b+3],rot[b+4],rot[b+5],pos[k+1],
        rot[b+6],rot[b+7],rot[b+8],pos[k+2],0,0,0,1);
      node.matrixWorldNeedsUpdate=true;
    }
    decorate(frame.mask);
    if(!manual){
      const opening=1-T.MathUtils.smoothstep(parseFloat(frame.time),0,.76);
      const retreat=task==='cube'?.44*T.MathUtils.smoothstep(parseFloat(frame.time),4.83,5.87):0;
      const w=mode==='overview'?1:Math.max(opening,retreat);
      const target=point(frame).lerp(v(0,-.026,.076),w);
      const eye=v(...tune.slice(0,3)).lerp(v(.043,-.567,.802),w);
      const fit=tune[3]+w*(1.34-tune[3]);
      controls.target.copy(target);
      camera.position.copy(eye.multiplyScalar(Math.max(1,fit/camera.aspect)).add(target));
      aiming=true;controls.update();aiming=false;
    }
    render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(w<=0||h<=0)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();pose(current);
  }
  function home(){manual=false;pose(current)}
  function toggle(e){mode=e.detail;home()}
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(!aiming)render()});
  view.addEventListener('contact-camera',toggle);
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  return {pose,home,destroy(){
    observer.disconnect();controls.dispose();view.removeEventListener('contact-camera',toggle);
    scene.traverse(o=>{
      o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();o.shadow?.dispose();
    });
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
