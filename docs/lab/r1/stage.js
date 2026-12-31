import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {studioLights} from '../g1flip/appearance.js';
import {platform} from '../g1flip/floor.js';
import spec from './model.js';

// MuJoCo is Z up. Convert the whole group, leaving the mesh and joint
// frames in their original local coordinates. Three (x,y,z) = MuJoCo (y,z,x).
const basis=new T.Matrix4().set(0,1,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,1);
function buildModel(mesh){
  const actual=new T.Group(),blue=new T.Group(),front=new T.Group();
  actual.quaternion.setFromRotationMatrix(basis);
  blue.quaternion.copy(actual.quaternion);front.quaternion.copy(actual.quaternion);
  const finish=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const ceramic=finish(0xe1e7f0,.23,.32), joints=finish(0x61717e,.64,.36);
  const grip=finish(0x252f36,.33,.48), visor=finish(0x15202e,.46,.24);
  const glass=new T.MeshStandardMaterial({color:0x5195dd,emissive:0x16385d,
    roughness:.47,metalness:.16,transparent:true,opacity:.76,depthWrite:false});
  // Depth prepass for the target alone. Hide internal faces and let the
  // actual robot remain visible when the two shapes overlap.
  const depth=new T.MeshBasicMaterial({colorWrite:false,depthWrite:true});
  const bodyCount=1+Math.max(...spec.parts.map(p=>p.body));
  const create=root=>Array.from({length:bodyCount},()=>{
    const b=new T.Group();b.matrixAutoUpdate=false;root.add(b);return b;
  });
  const bodies=create(actual),targets=create(blue),depths=create(front);
  let offset=0;
  for(const p of spec.parts){
    const vertices=Float32Array.from(new Int16Array(mesh,offset,p.count*3),x=>x*1e-5);
    offset+=p.count*6;
    const indices=new Uint16Array(mesh,offset,p.faces*3);offset+=p.faces*6;
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.BufferAttribute(vertices,3));
    geom.setIndex(new T.BufferAttribute(indices,1));geom.computeVertexNormals();
    const mat=/head_yaw/.test(p.name)?visor:/ankle_roll|wrist_roll/.test(p.name)?grip:
      /hip_roll|ankle_pitch|waist_roll|shoulder_roll|constraint|head_pitch/.test(p.name)?joints:ceramic;
    const robot=new T.Mesh(geom,mat);
    robot.name=p.name;robot.position.fromArray(p.position);
    const [w,x,y,z]=p.quat;robot.quaternion.set(x,y,z,w);robot.updateMatrix();robot.matrixAutoUpdate=false;
    const twin=robot.clone(),mask=robot.clone();
    twin.material=glass;mask.material=depth;mask.renderOrder=1;twin.renderOrder=2;
    robot.castShadow=robot.receiveShadow=true;
    bodies[p.body].add(robot);targets[p.body].add(twin);depths[p.body].add(mask);
  }
  if(offset!==mesh.byteLength)throw Error('Incomplete visual mesh');
  function set(pos,rot,nodes,ox=0,oy=0){
    if(pos.length!==nodes.length*3||rot.length!==nodes.length*9)throw Error('R1 body mismatch');
    for(let i=1;i<nodes.length;i++){
      const j=i*3,k=i*9,b=nodes[i];
      b.matrix.set(rot[k],rot[k+1],rot[k+2],pos[j]+ox,rot[k+3],rot[k+4],rot[k+5],pos[j+1]+oy,
        rot[k+6],rot[k+7],rot[k+8],pos[j+2],0,0,0,1);
      b.matrixWorldNeedsUpdate=true;
    }
  }
  return {actual,blue,front,bodies,targets,depths,set};
}

export function studio(view,id,initial){
  const t=(en,cn)=>initial.zh?cn:en;
  const scene=new T.Scene(),rig=buildModel(initial.mesh);
  scene.add(rig.actual,rig.front,rig.blue);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;canvas.className='robot-view';
  const camera=new T.PerspectiveCamera(35,1,.025,65);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.52;controls.maxDistance=9;
  controls.maxPolarAngle=Math.PI/2-.012;
  const lights=studioLights(scene,renderer);
  const marks=platform(scene,renderer,[],{slope:0,finish:'studio'});marks(0);
  const groundMark=new T.RingGeometry(.014,.023,18).rotateX(-Math.PI/2);
  const orange=new T.MeshBasicMaterial({color:0xff874b,side:T.DoubleSide});
  const dots=Array.from({length:28},()=>{const m=new T.Mesh(groundMark,orange);scene.add(m);return m});
  const legend=document.createElement('div');
  legend.className='r1-hud';
  legend.innerHTML='<button type="button" aria-pressed="true" class="r1-target">'+t('Target','目标')+'</button>'+
    '<span class="r1-robot">'+t('Simulated','仿真')+'</span>'+
    '<output></output>';
  const label=legend.lastElementChild,button=legend.querySelector('button');
  label.title=t('Current mean absolute error across 24 joints','当前 24 个关节的平均绝对角度误差');
  button.title=t('Show or hide the reference pose','显示或隐藏目标姿态');
  const frame=new T.Vector3(),focus=new T.Vector3(),direction=new T.Vector3(),side=new T.Vector3();
  const az=initial.yaw0+130*Math.PI/180;
  const up=new T.Vector3(0,1,0);
  let last=initial,manual=false,twin=true,updating=false;
  function redraw(){
    if(updating)return;
    side.subVectors(camera.position,controls.target).normalize().cross(up).normalize();
    const {pos,r1}=last;
    // Match render.py: align the reference horizontally to the simulated
    // pelvis, then shift it by 60 cm for display only. Keep root height.
    rig.blue.visible=rig.front.visible=twin;
    if(twin){
      const ox=pos[3]-r1.target[3]+side.z*.60,oy=pos[4]-r1.target[4]+side.x*.60;
      rig.set(r1.target,r1.rot,rig.targets,ox,oy);rig.set(r1.target,r1.rot,rig.depths,ox,oy);
    }
    renderer.render(scene,camera);
  }
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',redraw);
  function pose(s){
    const {pos,rot,r1:r}=s;
    rig.set(pos,rot,rig.bodies);last=s;
    for(let i=0;i<dots.length;i++){
      const p=r.contacts[i],dot=dots[i];
      dot.visible=!!p;
      if(p)dot.position.set(p[1],.004,p[0]);
    }
    label.textContent=r.phase+' · '+r.angle.toFixed(1)+'°';
    const tilt=14*Math.PI/180;
    if(manual)direction.subVectors(camera.position,controls.target);
    else{
      direction.set(-Math.sin(az)*Math.cos(tilt),Math.sin(tilt),-Math.cos(az)*Math.cos(tilt));
      direction.multiplyScalar(Math.max(2.82,(twin?2.74:2.04)/camera.aspect));
    }
    side.copy(direction).normalize().cross(up).normalize();
    frame.set(pos[4],.685,pos[3]).addScaledVector(side,twin?.30:0);
    if(s.reset||s.start||!r.time||s.done||s.checkpoint||manual)focus.copy(frame);
    else focus.lerp(frame,.29);
    camera.position.copy(direction).add(focus);controls.target.copy(focus);
    updating=true;controls.update();updating=false;lights(focus);redraw();
  }
  button.onclick=()=>{twin=!twin;button.setAttribute('aria-pressed',String(twin));pose({...last,reset:true})};
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();pose(last);
  }
  function home(){manual=false;pose({...last,reset:true})}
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
    renderer.dispose();renderer.forceContextLoss();canvas.remove();legend.remove();
  }
  view.replaceChildren(canvas,legend);observer.observe(view);resize();
  return {pose,home,destroy};
}
