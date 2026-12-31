// The public PiPER meshes use body coordinates, not collision-geom transforms.
// Keep the mesh loader and task-specific visual modules off other lab pages.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
const v=a=>new T.Vector3(...a);
function lights(scene,task){
  const key=new T.DirectionalLight(0xfff6e8,2.28);
  key.position.set(-.66,-.63,1.65);key.castShadow=true;
  const r=task==='pods'?.42:task==='cube'?.48:.58;
  Object.assign(key.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.05,far:4});
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.00034;key.shadow.bias=-.00016;
  const rim=new T.DirectionalLight(0xb8d6ff,1.25);rim.position.set(.82,.94,1.35);
  const front=new T.DirectionalLight(0xcadffc,.53);front.position.set(.41,-.63,.18);
  scene.add(key,rim,front,new T.HemisphereLight(0xf5f9ff,0xadbbc8,1.28));
}

export function copulaStage(view,initial){
  const {camera:settings,copula:cell}=initial;
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  lights(scene,cell.task);
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.PerspectiveCamera(settings.fov,1,.001,24);
  camera.up.set(0,0,1);
  camera.position.copy(v(settings.start.eye));
  const controls=new OrbitControls(camera,canvas);
  controls.target.copy(v(settings.start.target));
  controls.minDistance=.07;controls.maxDistance=4.4;
  controls.enablePan=true;
  const nodes=Array.from({length:cell.bodies},()=>{
    const node=new T.Group();node.matrixAutoUpdate=false;scene.add(node);return node;
  });
  // The arrow follows the evaluator event. It never enters the policy observation.
  let impulse;
  if(cell.task==='disturb'||cell.intervention){
    impulse=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),.1,0xff692e);
    impulse.visible=false;
    for(const mesh of impulse.children){
      mesh.material.transparent=true;mesh.material.depthWrite=false;
      mesh.material.depthTest=false;mesh.renderOrder=5;
    }
    scene.add(impulse);
  }
  let current=initial,manual=false,mode='auto',loading=true,dead=false,aiming=false,decorate;
  function render(){if(!dead&&!loading)renderer.render(scene,camera)}
  function pose(frame){
    current=frame;
    const {pos:p,rot:R}=frame;
    for(let i=0;i<nodes.length;i++){
      const a=9*i,b=3*i;
      nodes[i].matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      nodes[i].matrixWorldNeedsUpdate=true;
    }
    if(impulse){
      const change=frame.pz3?.shift;
      const event=change&&cell.task!=='cube'&&frame.pz3.segment<=2?
        {origin:change.before,age:0,vector:[.05,0],displacement:true}:frame.impulse;
      impulse.visible=!!event;
      if(event){
        const {origin:[x,y,z],vector:[fx,fy],age}=event;
        impulse.position.set(x,y,z+(event.displacement?.014:.033));
        impulse.setDirection(new T.Vector3(fx,fy,0).normalize());
        if(event.displacement)impulse.setLength(change.delta*.001,.006,.005);
        else impulse.setLength(.32*Math.hypot(fx,fy),.022,.016);
        for(const obj of impulse.children)obj.material.opacity=Math.min(1,(180-age)/125);
      }
    }
    if(decorate)decorate(p,frame);
    if(!manual){
      const target=v(settings.target),eye=v(settings.eye);
      // For the small earpiece, follow the actual free body through its lift.
      if(cell.task==='pods'){
        const point=new T.Vector3(p[57],p[58],p[59]-.009);
        eye.add(point);target.add(point);
      }
      // A whole-cube pickup can travel several cube widths. Follow the
      // free body, keeping the table in view as long as it is in reach.
      if(cell.task==='shuffle'){
        const point=new T.Vector3(p[57],p[58],Math.max(.044,p[59])-.045);
        eye.add(point);target.add(point);
      }
      // A doubled push can move a letter 30 cm past its goal. Keep the
      // displaced piece and the remaining word in view, above the controls.
      if(cell.task==='disturb'&&cell.split==='paired'){
        let left=-.19,right=.19,front=-.17,back=.12;
        for(let a=57;a<69;a+=3){
          left=Math.min(left,p[a]-.03);right=Math.max(right,p[a]+.03);
          front=Math.min(front,p[a+1]-.03);back=Math.max(back,p[a+1]+.03);
        }
        const span=Math.max(0,back-front-.29,right-left-.38);
        target.set((left+right)/2,(front+back)/2-.046,.013);
        eye.set(.014,-.37,.76).multiplyScalar(1+span*1.95).add(target);
      }
      if(cell.task==='cube'){
        // Keep a falling cube in view on failed and manual starts. All
        // framing is driven by live positions. It cannot affect physics.
        const delta=new T.Vector3(p[57],p[58],p[59]-.17);
        const drop=T.MathUtils.smoothstep(delta.length(),.035,.15);
        if(drop){
          const zoom=eye.clone().sub(target).multiplyScalar(.66*drop);
          target.addScaledVector(delta,.55*drop);
          eye.addScaledVector(delta,.55*drop).add(zoom);
        }
      }
      const time=parseFloat(frame.time);
      const wide=mode==='overview'?1:mode==='detail'?0:1-T.MathUtils.smoothstep(time,0,cell.task==='cube'?.82:.62);
      target.lerp(v(settings.start.target),wide);eye.lerp(v(settings.start.eye),wide);
      const fit=T.MathUtils.lerp(settings.fit,1.38,wide);
      controls.target.copy(target);
      camera.position.copy(eye.sub(target).multiplyScalar(Math.max(1,fit/camera.aspect)).add(target));
      aiming=true;controls.update();aiming=false;
    }
    render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    pose(current);
  }
  function home(){manual=false;pose(current)}
  function toggle(event){mode=event.detail;home()}
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(!aiming)render()});
  view.addEventListener('piper-camera',toggle);
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  function dispose(){
    scene.traverse(obj=>{
      obj.geometry?.dispose();obj.shadow?.dispose();
      obj.material?.map?.dispose();obj.material?.dispose();
    });
  }
  const ready=import('./appearance.js?v=pz3').then(async ({appearance})=>{
    if(dead)return;
    decorate=await appearance(cell,nodes);
    if(dead){dispose();return}
    loading=false;pose(current);
  }).catch(error=>{
    if(!dead){
      const label=document.createElement('span');
      label.className='table-status miss';label.textContent='PiPER · '+error.message;
      view.append(label);
    }
    throw error;
  });
  return {ready,pose,home,destroy(){
    dead=true;observer.disconnect();view.removeEventListener('piper-camera',toggle);
    controls.dispose();dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
