import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(...p)=>new T.Vector3(...p);
function geometry({type,size:[x,y,z]}){
  if(type===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(type===5)return new T.CylinderGeometry(x,x,2*y,52).rotateX(Math.PI/2);
  if(type===2)return new T.SphereGeometry(x,40,24).rotateX(Math.PI/2);
  throw Error('Unknown docking geometry');
}

// All visible shapes (except the featureless ground plane) come from the
// released MJCF. Collision-only proxies and the replay film are not drawn.
export function podsStage(view,initial){
  const zh=document.documentElement.lang.startsWith('zh');
  const scene=new T.Scene();
  scene.background=new T.Color(0x19282e);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';
  const choose=document.createElement('button');
  choose.type='button';choose.className='pods-view';
  choose.title=zh?'切换全景、充电盒近景、夹爪跟随':'Switch between the full arm, dock and gripper';
  view.replaceChildren(canvas,choose);
  const camera=new T.PerspectiveCamera(initial.camera.fov,1,.003,9);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.08;controls.maxDistance=3;controls.maxPolarAngle=Math.PI*.489;
  const actors=[],shapes=new Map(),paints=new Map(),geometries=new Map();
  for(const o of initial.shapes){
    const {color:[r,g,b]}=o;
    const paint=[r,g,b].join();
    if(!paints.has(paint)){
      const metal=r>.4&&r<.7;
      const color=new T.Color(r**1.72,g**1.72,b**1.72);
      const mat=new T.MeshStandardMaterial({color,metalness:metal?.45:.06,roughness:metal?.29:r>.75?.36:.63});
      if(g>.90&&r<.20)mat.emissive.copy(color).multiplyScalar(.48);
      paints.set(paint,mat);
    }
    const key=[o.type,...o.size].join();
    if(!geometries.has(key))geometries.set(key,geometry(o));
    const mesh=new T.Mesh(geometries.get(key),paints.get(paint));
    mesh.matrixAutoUpdate=false;
    mesh.castShadow=o.body!=='world'||o.name.startsWith('nest');
    mesh.receiveShadow=true;
    mesh.name=o.name||o.body;
    if(o.name)shapes.set(o.name,o.i);
    actors.push([o.i*3,o.i*9,mesh]);
    scene.add(mesh);
  }
  const floor=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial({color:0x202e39,roughness:.82}));
  floor.position.z=-.002;floor.receiveShadow=true;scene.add(floor);
  const ambient=new T.HemisphereLight(0xf7fdff,0xafc5d8,1.58);
  ambient.position.set(.25,-.25,1);scene.add(ambient);
  const key=new T.DirectionalLight(0xfff0dd,2.04);
  key.position.set(-.47,-.54,1.39);key.target.position.set(0,.057,.105);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.51,right:.51,top:.51,bottom:-.51,near:.1,far:2.5});
  key.shadow.bias=-.00008;key.shadow.normalBias=.00055;
  const edge=new T.DirectionalLight(0xc8e5ff,1.17);
  edge.position.set(.9,.87,.82);
  scene.add(key,key.target,edge);
  const render=()=>renderer.render(scene,camera);
  const center=(p,n)=>vec().fromArray(p,shapes.get(n)*3);
  const dock=center(initial.pos,'floor').setZ(.106);
  const tool=vec();
  const grip=(p)=>tool.copy(center(p,'padA')).lerp(center(p,'padB'),.5);
  let preset=0,manual=false,last;
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',render);
  function pose({pos:p,rot:a,time}){
    if(time===last)return;
    last=time;
    for(const [t,r,mesh] of actors){
      mesh.matrix.set(a[r],a[r+1],a[r+2],p[t],a[r+3],a[r+4],a[r+5],p[t+1],
        a[r+6],a[r+7],a[r+8],p[t+2],0,0,0,1);
      mesh.matrixWorldNeedsUpdate=true;
    }
    grip(p);
    if(preset===2&&!manual){
      camera.position.add(tool.clone().sub(controls.target));controls.target.copy(tool);
      controls.update();
    }
    render();
  }
  function angle(n){
    preset=n;manual=false;
    const label=zh?['看充电盒','跟随夹爪','查看全景']:['Dock view','Track jaws','Full view'];
    choose.textContent=label[n];
    const cfg=initial.camera;
    const aim=n===0?vec(...cfg.target):n===1?dock:tool;
    const dir=(n===0?vec(...cfg.eye).sub(aim):n===1?vec(.33,-1,.77):vec(-.32,-1,.48)).normalize();
    const right=vec().crossVectors(camera.up,dir).normalize(),up=vec().crossVectors(dir,right);
    const slope=Math.tan(camera.fov*Math.PI/360);
    let radius=0;
    function fit(p){
      const v=p.sub(aim);
      radius=Math.max(radius,v.dot(dir)+1.1*Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(up)))/slope);
    }
    if(n===0){
      for(const x of [-.32,.32])for(const y of [-.19,.19])fit(vec(x,y,0));
      for(const x of [-.26,.23])for(const y of [-.1,.065])fit(vec(x,y,.58));
      for(const x of [-.05,.05])fit(vec(x,.36,.29));
      fit(vec(-.26,.22,.36));
      radius*=camera.aspect>1.14?.909:.94;
    }else{
      const box=n===1?[.136,.083,.112]:[.08,.05,.088];
      for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
        fit(vec(aim.x+x*box[0],aim.y+y*box[1],aim.z+z*box[2]));
    }
    controls.target.copy(aim);
    camera.position.copy(aim).addScaledVector(dir,radius);
    controls.update();render();
  }
  choose.onclick=()=>angle((preset+1)%3);
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(manual)render();else angle(preset);
  }
  pose(initial);
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  return {pose,home:()=>angle(0),destroy(){
    observer.disconnect();controls.removeEventListener('change',render);
    controls.dispose();key.shadow.dispose();floor.geometry.dispose();floor.material.dispose();
    for(const g of geometries.values())g.dispose();
    for(const m of paints.values())m.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();choose.remove();
  }};
}
