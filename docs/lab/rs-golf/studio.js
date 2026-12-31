// Spectator renderer. Body transforms come from a second mjData using the
// newly integrated joints. Marker positions are taken from sensor reads.
// The Python policy has no image input and never reads this scene.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const v=(...xs)=>new T.Vector3(...xs);
const point=a=>v().fromArray(a);
const material=(color,roughness=.48,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
const solid=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,transparent:true,
  depthWrite:false,depthTest:false,side:T.DoubleSide});
const mint=0x6df2c1,blue=0x66cfff,amber=0xffba54;

function geometry(s,meshes){
  if(s.kind===7){
    const g=new T.BufferGeometry(),{xyz,ix}=meshes[s.mesh];
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setIndex(new T.BufferAttribute(ix,1));
    g.computeVertexNormals();
    return g;
  }
  const [x,y,z]=s.size;
  if(s.kind===0)return new T.PlaneGeometry(2*x,2*y);
  if(s.kind===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(s.kind===5)return new T.CylinderGeometry(x,x,y*2,40).rotateX(Math.PI/2);
  if(s.kind===2)return new T.SphereGeometry(x,32,20);
  throw Error('Unknown Panda shape');
}

function surface(body,s,geo){
  if(s.name==='floor')return material(0x202a2b,.94,0);
  if(body==='table')return material(s.kind===6?0x44565b:0x314049,.7);
  if(body.startsWith('bin'))return material(s.kind===5?0x434d58:s.size[2]===.02?0x415962:0x819a9d,.58);
  if(body.startsWith('fixed_mount'))return material(0x69767f,.5,.32);
  if(body.startsWith('robot')){
    const [r,g,b]=s.rgb||[.95,.95,.95];
    if(Math.max(r,g,b)<.45)return material(0x29313a,.48,.26);
    return material(new T.Color().setRGB(r*.94,g*.95,b*.96,T.SRGBColorSpace),.36,.11);
  }
  if(body.includes('finger'))return material(0x243642,.48,.33);
  if(body.startsWith('gripper'))return material(0xe8e7e2,.33,.2);
  if(body==='Can_main'){
    // Use the original can surface. Recolour the two rims without its label.
    const pos=geo.getAttribute('position'),uv=new Float32Array(pos.count*2);
    const q=new T.Quaternion(s.q[1],s.q[2],s.q[3],s.q[0]),pt=v();
    const z=Array.from({length:pos.count},(_,i)=>pt.fromBufferAttribute(pos,i).applyQuaternion(q).z);
    const hi=Math.max(...z),lo=Math.min(...z);
    for(let i=0;i<z.length;i++){uv[2*i]=.5;uv[2*i+1]=(z[i]-lo)/(hi-lo)}
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    const bands=new Uint8Array(128*4);
    for(let i=0;i<128;i++){
      const k=Math.min(i,127-i);
      bands.set(k<9?[194,210,219,255]:k<14?[255,230,185,255]:[255,93,34,255],4*i);
    }
    const map=new T.DataTexture(bands,1,128);
    map.colorSpace=T.SRGBColorSpace;map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
    return new T.MeshStandardMaterial({map,roughness:.34,metalness:.3});
  }
  if(body==='peg1')return material(0x29bf92,.39,.37);
  if(body==='peg2')return material(0x85949e,.4,.36);
  if(body==='SquareNut_main')return material(0xff893a,.35,.35);
  if(body==='cubeB_main')return material(0x2bc69e);
  return material(0xff762e);
}

// A sparse 50 mm registration grid, on the visual worktop only.
function grid(mesh,halfSize){
  const span=.05,pts=[];
  const [x,y,z]=halfSize;
  for(let i=0;i<2;i++){
    const a=i?y:x,b=i?x:y;
    for(let j=-Math.floor((a-.005)/span);j*span<a-.005;j++){
      for(const t of [-b+.005,b-.005])pts.push(i?t:j*span,i?j*span:t,z+.00015);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  mesh.add(new T.LineSegments(g,new T.LineBasicMaterial({transparent:true,color:0xb5dbde,opacity:.12,depthWrite:false})));
}
function bodySet(scene,{draw,bodies,meshes}){
  const groups=bodies.map(()=>new T.Group()),jaws=[],pads=[];
  const shapes=new Map();
  let floor;
  for(const s of draw){
    const body=bodies[s.body];
    let g=shapes.get(s.mesh);
    if(!g){
      g=geometry(s,meshes);
      if(s.mesh)shapes.set(s.mesh,g);
    }
    const mesh=new T.Mesh(g,surface(body,s,g));
    mesh.position.fromArray(s.p);
    mesh.quaternion.set(s.q[1],s.q[2],s.q[3],s.q[0]);
    mesh.castShadow=true;mesh.receiveShadow=true;
    if(s.name==='floor'){floor=mesh;floor.castShadow=false;floor.visible=false}
    if(body==='table'&&s.kind===6||body.startsWith('bin')&&s.size[2]===.02)grid(mesh,s.size);
    if(s.pad!=null){
      // The native model's collision pad is normally hidden. Highlight that
      // exact box only when the matching pad touches this task's object.
      mesh.material.dispose();mesh.material=solid(amber,.57);mesh.visible=false;
      mesh.castShadow=mesh.receiveShadow=false;mesh.renderOrder=4;pads[s.pad]=mesh;
    }else if(body.includes('finger'))jaws.push({mesh,id:s.body,pad:body.includes('leftfinger')?0:1});
    groups[s.body].add(mesh);
  }
  for(const g of groups){g.matrixAutoUpdate=false;scene.add(g)}
  function pose({pos:p,rot:r}){
    for(const [i,g] of groups.entries()){
      const k=9*i,b=3*i;
      g.matrix.set(r[k],r[k+1],r[k+2],p[b],r[k+3],r[k+4],r[k+5],p[b+1],
        r[k+6],r[k+7],r[k+8],p[b+2],0,0,0,1);
      g.matrixWorldNeedsUpdate=true;
    }
  }
  function contacts(touch,visible){
    pads.forEach((mesh,i)=>mesh.visible=visible&&touch.which[i]);
    for(const {mesh,pad,id} of jaws){
      const on=visible&&touch.hits.some(x=>x.pad===pad||x.body===id);
      mesh.material.emissive.setHex(on?0x855509:0x000000);
    }
  }
  return {pose,contacts,floor};
}
function stroke(parent,color,alpha,n,order=3){
  const geometry=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(n*3),3);
  geometry.setAttribute('position',p);
  const line=new T.Line(geometry,new T.LineBasicMaterial({
    color,transparent:true,opacity:alpha,depthWrite:false,depthTest:false}));
  line.frustumCulled=false;line.renderOrder=order;
  parent.add(line);
  return path=>{
    for(let i=0;i<path.length;i++)p.setXYZ(i,...path[i]);
    p.needsUpdate=true;geometry.setDrawRange(0,path.length);
  };
}
function contours(scene,task){
  const group=new T.Group();scene.add(group);
  function shape(g,c,a,z){
    const m=new T.Mesh(g,solid(c,a));group.add(m);m.renderOrder=z;return m;
  }
  function dot(c,r){
    const m=shape(new T.SphereGeometry(r,18,10),c,.89,7);
    const ring=shape(new T.RingGeometry(r*1.75,r*2,28),c,.9,6);
    return {ring,move(x){
      ring.visible=m.visible=!!x;
      if(x){m.position.fromArray(x);ring.position.copy(m.position)}
    }};
  }
  const lift=task==='rs-Lift',stack=task==='rs-Stack',can=task==='rs-PickPlaceCan';
  const p=dot(blue,can?.006:.003),a=dot(amber,can?.006:.0035);
  const trail=stroke(group,0xffb278,.9,501),vector=stroke(group,amber,.94,3);
  const region=stroke(group,mint,.89,5);
  const tint=shape(new T.PlaneGeometry(1,1),mint,.11,2);
  const setRegion=(x,y,z,w,h)=>{
    tint.scale.set(w,h,1);tint.position.set(x,y,z);
    region([[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([i,j])=>[x+i*w/2,y+j*h/2,z]));
  };
  const offset=stroke(group,mint,.85,2);
  function draw(s){
    const input=s.input,observed=lift||stack?9:16;
    p.move((s.next||input).slice(observed,observed+3));
    trail(s.trail);
    if(lift){
      const [x,y,z]=s.point;
      setRegion(x,y,.84,.085,.085);
      offset([[x,y,z],[x,y,.84]]);
    }else if(stack){
      const [x,y,z]=s.target;
      // B moves too. Mark its centre, not a fixed waypoint.
      const q=new T.Quaternion(...s.baseRotation);
      const top=v(0,0,.025).applyQuaternion(q).add(v(x,y,z));
      tint.position.copy(top);tint.quaternion.copy(q);tint.scale.set(.05,.05,1);
      region([[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([i,j])=>
        v(i*.025,j*.025,0).applyQuaternion(q).add(top).toArray()));
      offset([s.point,[x,y,s.point[2]]]);
    }else if(can)setRegion(.1975,.4025,.9,.195,.245);
    else{
      const [x,y]=s.target;
      setRegion(x,y,.87,.06,.06);offset([s.point,[x,y,s.point[2]]]);
    }
    a.move(s.goal);
    vector(s.goal?[input.slice(0,3),s.goal]:[]);
  }
  return {group,draw,face(camera){
    for(const dot of [p,a])dot.ring.quaternion.copy(camera.quaternion);
  }};
}

// Frame the actual seed rather than a fixed trajectory. The close shot stays
// still until the reader changes it. The last two views track a moving body.
function framing(initial){
  const {task}=initial.camera;
  const {point:p,hand:h,target:q}=initial.panda;
  const can=task==='rs-PickPlaceCan',nut=task==='rs-NutAssemblySquare',stack=task==='rs-Stack';
  const points=[p,h,q];
  let offset=[.61,-.36,.235];
  if(stack){
    const [x,y]=[q[0]-p[0],q[1]-p[1]];
    const side=y<0?-1:1;
    const c=Math.atan2(-side*x,side*y);
    const angle=c+(c>=0?-.48:.48);
    offset=[Math.cos(angle)*.75,Math.sin(angle)*.75,.31];
    points.push([q[0],q[1],1.003]);
  }else if(can){
    offset=[1.1,-.28,.97];
    points.push([.09,-.48,.81],[.09,.5,.85],[.15,.35,1.08]);
  }else if(nut){
    offset=[.45,.87,.47];
    points.push([.23,.1,1.07],[p[0]-.07,p[1],.835]);
  }
  const box=new T.Box3().setFromPoints(points.map(point));
  const center=box.getCenter(v());
  center.z=can?.94:nut?.944:.912;
  return {center,offset:point(offset),bounds:points.map(point)};
}

export function pandaStage(view,initial){
  const {zh}=initial.camera,t=(en,cn)=>zh?cn:en;
  const camera=new T.PerspectiveCamera(35,1,.008,14),scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  camera.up.set(0,0,1);
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  canvas.setAttribute('aria-label',t('Franka Panda. Drag to orbit and scroll to zoom.','Franka Panda。拖动旋转视角，滚动缩放。'));
  const rig=bodySet(scene,initial.actors),marks=contours(scene,initial.camera.task);
  const key=new T.DirectionalLight(0xfff2e5,2.53);
  key.position.set(1.6,-.8,3.5);key.target.position.set(0,0,.78);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.05,right:1.05,top:1.05,bottom:-1.05,near:.3,far:5.6});
  key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.000085;key.shadow.normalBias=.0007;
  const rim=new T.DirectionalLight(0xe0f1ff,1.49);rim.position.set(-.6,2,1.2);
  scene.add(key,key.target,rim,new T.HemisphereLight(0xf7faff,0xb1bed8,1.61));
  const orbit=new OrbitControls(camera,canvas);orbit.minDistance=.13;orbit.maxDistance=4.3;orbit.enablePan=false;
  const angle=document.createElement('button'),toggle=document.createElement('button');
  angle.type=toggle.type='button';angle.className='fetch-angle';
  toggle.className='rs-marks';toggle.textContent=t('Markers','标记');
  toggle.setAttribute('aria-pressed','true');
  toggle.title=t('Blue marks the latest measured centre. Gold shows the 50 ms wrist goal. Green marks the task target. Finger contact glows orange.',
    '蓝点为最新物体中心读数，金点为本次 50 毫秒夹持目标，绿色为任务目标。手指接触时亮起橙色。');
  const box=document.createElement('div');box.className='rs-camera';box.append(canvas);
  view.replaceChildren(box,angle,toggle);
  const {offset,center,bounds}=framing(initial);
  const shots=[t('Work area','操作区'),t('Full arm','全景'),t('Above','俯视'),t('Follow grip','跟随夹爪'),t('Object','跟随物体')];
  let mode=0,manual=false,latest=initial.panda,changing=false;
  function render(){
    rig.floor.visible=mode===1||mode===4||latest.point[2]<.8;
    marks.face(camera);renderer.render(scene,camera);
  }
  orbit.addEventListener('change',()=>{if(!changing)render()});
  orbit.addEventListener('start',()=>{manual=true});
  const observed=()=>mode===4?latest.point:latest.hand;
  function place(){
    changing=true;
    const at=mode===1?v(-.19,0,1):mode>=3?point(observed()):center;
    const delta=mode===1?v(1.87,-2.47,1.35):mode===2?v(.001,-.002,offset.length()):mode===3?v(.255,-.21,.107):
      mode===4?v(.19,.27,.20):offset;
    orbit.target.copy(at);
    const max=mode===0||mode===2?30:1;
    let ratio=mode===1?Math.max(.9,1/camera.aspect):1;
    for(let j=0;j<max;j++){
      camera.position.copy(delta).multiplyScalar(ratio).add(at);
      camera.lookAt(at);camera.updateMatrixWorld();
      if(bounds.every(p=>{const q=p.clone().project(camera);
        return Math.abs(q.x)<.8&&q.y>-.56&&q.y<.58}))break;
      ratio*=1.04;
    }
    orbit.update();changing=false;
    angle.textContent=shots[(mode+1)%shots.length];angle.title=shots[mode]+' → '+angle.textContent;
    angle.dataset.view=['work','full','above','grip','object'][mode];
  }
  function home(){manual=false;mode=0;place();render()}
  angle.onclick=()=>{mode=(mode+1)%shots.length;manual=false;place();render()};
  toggle.onclick=()=>{
    marks.group.visible=!marks.group.visible;
    toggle.setAttribute('aria-pressed',String(marks.group.visible));
    rig.contacts(latest.touch,marks.group.visible);render();
  };
  function pose(frame){
    latest=frame.panda;
    rig.pose(frame);rig.contacts(latest.touch,marks.group.visible);marks.draw(latest);
    if(mode>=3){
      const next=point(observed());camera.position.add(next.clone().sub(orbit.target));orbit.target.copy(next);
    }
    render();
  }
  function resize(){
    const w=box.clientWidth,h=box.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!manual)place();
    render();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(box);resize();pose(initial);
  return {home,pose,destroy(){
    observer.disconnect();orbit.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
    angle.remove();toggle.remove();box.remove();
  }};
}
