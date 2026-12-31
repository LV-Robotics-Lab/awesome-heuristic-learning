import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {hud} from './hud.js?v=armm2';

const vec=(a,offset=0)=>new T.Vector3().fromArray(a,offset);
const blue=new T.Color('#47b8af'),orange=new T.Color('#ec874c'),red=new T.Color('#fa3829');
const axis=new T.Vector3(0,1,0);
function activity(c,v){
  const x=Math.sqrt(Math.min(1,Math.max(0,v*3.4)));
  return x<.6?c.copy(blue).lerp(orange,x/.6):c.copy(orange).lerp(red,(x-.6)/.4);
}
function line(color,depthTest=true){
  const l=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color,depthTest,
    depthWrite:false,transparent:true,opacity:.92}));
  l.frustumCulled=false;return l;
}
function curve(l,data){
  l.visible=data.length>=6;
  if(!l.visible)return;
  const n=data.length;
  let a=l.geometry.getAttribute('position');
  if(!a||a.array.length<n){
    if(a)l.geometry.dispose();
    a=new T.BufferAttribute(new Float32Array(Math.max(n,1020)),3);
    l.geometry.setAttribute('position',a);
  }
  a.array.set(data);a.needsUpdate=true;
  l.geometry.setDrawRange(0,n/3);
}
function reference(size){
  const group=new T.Group();
  const circle=new T.TorusGeometry(size,size*.078,10,70);
  const mat=new T.MeshBasicMaterial({color:'#ffb654',transparent:true,opacity:.95,depthTest:false});
  const rim=new T.Mesh(circle,mat);rim.renderOrder=5;group.add(rim);
  const halo=new T.Mesh(new T.SphereGeometry(size,32,18),new T.MeshBasicMaterial({
    color:'#ef9e36',transparent:true,opacity:.18,depthWrite:false}));
  group.add(halo);
  const center=new T.Mesh(new T.SphereGeometry(.17*size,16,12),mat);group.add(center);center.renderOrder=6;
  return group;
}

export function studio(view,id,initial){
  const a=initial.anatomy,arm=a.group==='arm';
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(26,1,.008,12);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const el=renderer.domElement;el.className='robot-view';
  el.setAttribute('aria-label',a.zh?'真实骨骼、肌肉收缩和指尖目标':'Anatomy, muscle activation and fingertip target');
  view.replaceChildren(el);
  cam.up.set(0,0,1);
  const orbit=new OrbitControls(cam,el);
  orbit.enableDamping=false;orbit.minDistance=.1;orbit.maxDistance=9;
  scene.add(cam,new T.HemisphereLight('#fff4e3','#7ab4b0',1.6));
  function light(parent,c,p,s){const l=new T.DirectionalLight(c,s);l.position.set(...p);parent.add(l)}
  light(scene,'#ffe1bb',[3,-5,5],2.4);light(scene,'#bcdcff',[-2,2,3],1.75);light(cam,'#fff7ef',[0,2,2],.7);
  if(!arm){
    const grid=new T.GridHelper(1.6,16,0x5da69c,0x608887);
    grid.rotation.x=Math.PI/2;grid.position.set(-.025,.05,.0005);
    grid.material.transparent=true;grid.material.opacity=.42;grid.material.depthWrite=false;scene.add(grid);
    const floor=new T.Mesh(new T.CircleGeometry(.84,72),new T.MeshBasicMaterial({
      color:'#102927',transparent:true,opacity:.5,depthWrite:false}));
    floor.position.set(-.025,.05,-.001);scene.add(floor);
  }
  const skeleton=new T.Group();scene.add(skeleton);
  const material=new T.MeshStandardMaterial({color:'#e8d9b9',roughness:.64});
  for(const part of a.parts){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(part.vertex,3));
    g.setIndex(new T.BufferAttribute(part.faces,1));g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);mesh.userData.id=part.id;mesh.matrixAutoUpdate=false;
    skeleton.add(mesh);
  }
  const paths=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,8),
    new T.MeshStandardMaterial({color:'#fff',roughness:.61}),initial.reach.wrap.length/3);
  paths.frustumCulled=false;scene.add(paths);
  const size=arm?.0125:.025;
  const target=reference(size);
  const tip=new T.Mesh(new T.SphereGeometry(size*.46,20,16),
    new T.MeshBasicMaterial({color:'#69ffef',depthTest:false,transparent:true}));
  tip.renderOrder=7;
  const trace=line('#72f3db'),offset=line('#83e8f2',false),prediction=line('#f6bd70');
  const expected=arm?line('#a2b7e7'):null;
  scene.add(tip,target,trace,offset,prediction);
  if(expected)scene.add(expected);
  const meter=hud(view,a,()=>pose({reach:state}),cameraMode);
  let state=initial.reach,started=false,focus=false;
  const block=new T.Object3D(),col=new T.Color(),delta=new T.Vector3();
  const b=new T.Vector3(),c=new T.Vector3();

  const closecam=new T.PerspectiveCamera(21,1,.004,8);
  closecam.up.set(0,0,1);
  const box=document.createElement('div');box.className='mb-detail';
  box.setAttribute('aria-hidden','true');view.append(box);
  let cw=0,ch=0,clip;
  function draw(){
    if(!cw)return;
    target.quaternion.copy(cam.quaternion);
    renderer.setViewport(0,0,cw,ch);
    renderer.setScissorTest(false);renderer.setClearColor(0,0);
    renderer.render(scene,cam);
    const show=clip&&!focus;
    box.hidden=!show;
    if(!show)return;
    const [x,y,w,h]=clip;
    const center=tip.position.clone().lerp(target.position,.5);
    const radius=tip.position.distanceTo(target.position);
    const height=Math.max(arm?.161:size*6,1.21*radius+2*size);
    closecam.aspect=w/h;
    closecam.position.copy(center).addScaledVector(
      (arm?new T.Vector3(-.27,-1,.34):new T.Vector3(-.89,.26,.37)).normalize(),height/(2*Math.tan(closecam.fov*Math.PI/360)));
    closecam.lookAt(center);closecam.updateProjectionMatrix();
    target.quaternion.copy(closecam.quaternion);
    renderer.setScissor(x,y,w,h);renderer.setViewport(x,y,w,h);
    renderer.setScissorTest(true);renderer.setClearColor(0x132927,1);
    renderer.render(scene,closecam);renderer.setScissorTest(false);
  }
  function pose({reach:s}){
    state=s;
    const {positions:p,rotations:r}=s;
    skeleton.visible=!meter.focus.only;
    for(const mesh of skeleton.children){
      const k=mesh.userData.id*3,i=k*3;
      mesh.matrix.set(
        r[i],r[i+1],r[i+2],p[k],r[i+3],r[i+4],r[i+5],p[k+1],r[i+6],r[i+7],r[i+8],p[k+2],0,0,0,1);
      mesh.matrixWorldNeedsUpdate=true;
    }
    const palette=[];
    let count=0;
    for(let j=0;j<a.tendons.length;j++){
      const id=a.tendons[j],n=s.count[id],addr=s.address[id],v=s.active[j];
      const selected=meter.focus.muscle===j;
      activity(col,v);palette.push('#'+col.getHexString());
      if(selected)col.set('#fff169');else if(meter.focus.muscle>=0)col.multiplyScalar(.57);
      for(let i=1;i<n;i++){
        b.fromArray(s.wrap,(addr+i-1)*3);c.fromArray(s.wrap,(addr+i)*3);
        const h=delta.subVectors(c,b).length();
        if(!(h>1e-8))continue;
        const radius=(arm?.00225:.0032)*(selected?2.05:(j<210&&!arm?.63:1))*
                     (.95+.7*Math.sqrt(Math.max(0,v)))*(h>.1?1.18:.9);
        block.position.lerpVectors(b,c,.5);
        block.quaternion.setFromUnitVectors(axis,delta.multiplyScalar(1/h));
        block.scale.set(radius,h+.57*radius,radius);block.updateMatrix();
        paths.setMatrixAt(count,block.matrix);paths.setColorAt(count,col);count++;
      }
    }
    paths.count=count;paths.instanceMatrix.needsUpdate=true;
    if(paths.instanceColor)paths.instanceColor.needsUpdate=true;
    target.position.copy(vec(s.target));tip.position.copy(vec(s.path,s.path.length-3));
    curve(offset,[...tip.position.toArray(),...s.target]);
    curve(trace,s.path);curve(prediction,s.nominal);
    if(arm)curve(expected,s.reference);
    meter.update(s,palette);
    if(started)draw();
  }
  function cameraMode(zoom){
    focus=zoom;
    const x=vec(state.target);
    const center=arm?new T.Vector3(-.067,-.095,1.18):new T.Vector3(-.066,.04,.86);
    const dir=(arm?(zoom?new T.Vector3(-.22,-1,.4):new T.Vector3(-.96,.35,.21)):new T.Vector3(-.95,.16,.19)).normalize();
    if(zoom)center.copy(arm?vec(state.reference):x);
    const extent=zoom?(arm?.245:.349):arm?1.10*ch/Math.max(140,ch-(cw<560?154:120)):1.81*ch/Math.max(140,ch-(cw<560?157:127));
    const distance=extent/(2*Math.tan(cam.fov*Math.PI/360))*Math.max(1,.73/cam.aspect);
    const side=clip&&!zoom?(arm?.039:.072):0;
    const top=cw<560?40:45,bot=cw<560?113:82;
    cam.setViewOffset(cw,ch,side*cw,(bot-top)/2,cw,ch);cam.updateProjectionMatrix();
    cam.position.copy(center).addScaledVector(dir,distance);
    orbit.target.copy(center);orbit.update();draw();
  }
  function home(){meter.clear();cameraMode(false);pose({reach:state})}
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
    renderer.setSize(w,h,false);
    cam.aspect=w/h;
    // Reserve the strip at the bottom for the activation meter.
    cw=w;ch=h;
    const side=Math.floor(Math.min(.32*w,h-251));
    const iw=Math.round(Math.min(w*.327,side*1.57));
    clip=w>=(arm?600:540)&&side>=95?[w-iw-14,134,iw,side]:null;
    if(clip)Object.assign(box.style,{right:'14px',bottom:'134px',width:iw+'px',height:side+'px'});
    cam.updateProjectionMatrix();
    if(!started){started=true;home()}else cameraMode(focus);
  }
  const obs=new ResizeObserver(resize);obs.observe(view);orbit.addEventListener('change',draw);
  pose(initial);resize();
  return {pose,home,destroy(){
    obs.disconnect();orbit.dispose();meter.destroy();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    paths.dispose();renderer.dispose();renderer.forceContextLoss();el.remove();box.remove();
  }};
}
