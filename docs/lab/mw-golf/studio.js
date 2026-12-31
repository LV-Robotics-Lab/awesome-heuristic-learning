// Spectator view of the same mj330 poses. Colors and meter overlays are for
// the reader. The policy receives MT1's state vector and never reads pixels.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vector=(...v)=>new T.Vector3(...v);
const ink=(color,opacity=1)=>new T.MeshBasicMaterial({
  color,opacity,transparent:true,depthWrite:false,depthTest:false
});
const surface=(color,roughness=.56,metalness=.11)=>new T.MeshStandardMaterial({color,roughness,metalness});
function shape(s,meshes){
  const [x,y,z]=s.size;
  if(s.type===2)return new T.SphereGeometry(x,28,18);
  if(s.type===3)return new T.CapsuleGeometry(x,2*y,12,24).rotateX(Math.PI/2);
  if(s.type===4)return new T.SphereGeometry(1,28,18).scale(x,y,z);
  if(s.type===5)return new T.CylinderGeometry(x,x,2*y,40).rotateX(Math.PI/2);
  if(s.type===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(s.type!==7)throw Error('Unsupported Sawyer surface');
  const g=new T.BufferGeometry(),{v,f}=meshes[s.mesh];
  g.setAttribute('position',new T.BufferAttribute(v,3));g.setIndex(new T.BufferAttribute(f,1));
  g.computeVertexNormals();
  return g;
}
function coating(s){
  const b=s.body;
  if(b==='tablelink')return surface(s.type===6?0x405456:0x263337,.77);
  if(b==='RetainingWall')return surface(0x647578,.48,.33);
  if(b==='obj'||b==='peg'||s.name==='btnGeom')return surface(0xff671f,.38,.07);
  if(b==='leftpad'||b==='rightpad')return surface(b==='leftpad'?0x6fdcef:0xfcfcfa,.51,.09);
  if(b==='rightclaw'||b==='leftclaw'||b==='hand')return surface(0x34454c,.39,.43);
  if(s.name==='handle'||s.name==='objGeom'||b==='windowb_a'&&s.type!==7)return surface(0xffad4d,.34,.17);
  if(b==='drawer_link')return surface(0xb5c5ad);
  if(b==='drawercase_link')return surface(0x647c73);
  if(b==='door_link'||b==='doorlockB')return surface(b==='door_link'?0x98aeb8:0x526674,.49,.26);
  if(b.startsWith('right_')||b==='head')return surface(s.type===5?0x182326:0xb92727,.45,.17);
  if(s.color[3]<.95)return new T.MeshStandardMaterial({color:0x8fd3e9,transparent:true,opacity:Math.min(1,s.color[3]+.12),
    roughness:.27,metalness:.08,depthWrite:false,side:T.DoubleSide});
  const c=new T.Color().setRGB(...s.color.slice(0,3),T.SRGBColorSpace);
  return surface(c);
}

function line(parent,count,color,opacity,overlay=false,segments=false){
  const g=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(3*count),3);
  g.setAttribute('position',points);
  const material=new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:!overlay});
  const obj=segments?new T.LineSegments(g,material):new T.Line(g,material);
  obj.frustumCulled=false;
  if(overlay)obj.renderOrder=4;
  parent.add(obj);
  return values=>{
    values.forEach(([x,y,z],i)=>points.setXYZ(i,x,y,z));
    points.needsUpdate=true;g.setDrawRange(0,values.length);
  };
}
function benchGrid(parent){
  const grid=[];
  for(let i=-13;i<=13;i++)grid.push([.05*i,-.37,.02715],[.05*i,.37,.02715]);
  for(let i=-7;i<=7;i++)grid.push([-.67,.05*i,.02715],[.67,.05*i,.02715]);
  line(parent,grid.length,0xbed5d2,.092,false,true)(grid);
  const fine=[];
  for(let i=-64;i<=64;i++){
    const mark=i%10===0?.022:i%5===0?.014:.006;
    fine.push([.01*i,.35,.02728],[.01*i,.35-mark,.02728]);
  }
  line(parent,fine.length,0xd5f5ea,.36,false,true)(fine);
}
function mark(group,r,color){
  const p=new T.Mesh(new T.SphereGeometry(r,20,14),ink(color,.94));
  p.renderOrder=6;group.add(p);return p;
}

function markers(scene,camera,{limit,axis,task}){
  const group=new T.Group();scene.add(group);
  const score=mark(group,.0053,0xffbb65),center=mark(group,.0055,0x58edbf);
  const sensed=mark(group,.007,0x89d3ff),command=mark(group,.005,0xe7faff);
  const trace=line(group,501,0xffac62,.73,true);
  const error=line(group,2,0x69f4cd,.82,true);
  const guide=line(group,2,0xa2ddff,.81,true);
  const heading=line(group,2,0xdffaff,.92,true);
  const bracket=line(group,6,0x64fac6,.92,true,true);
  const scale=task==='mw-peg-insert-side'?[1,.5,.5]:[1,1,1];
  const target=new T.Group();group.add(target);
  if(axis<0){
    const ball=new T.Mesh(new T.SphereGeometry(limit,40,30),ink(0x22e9ad,.095));
    ball.scale.fromArray(scale);ball.renderOrder=2;target.add(ball);
    for(const [u,v] of [[0,1],[1,2],[0,2]]){
      const ring=Array.from({length:81},(_,i)=>{
        const p=[0,0,0],angle=i*Math.PI/40;
        p[u]=limit*scale[u]*Math.cos(angle);p[v]=limit*scale[v]*Math.sin(angle);
        return p;
      });
      line(target,ring.length,0x63ffca,.6,true)(ring);
    }
  }
  const second=mark(group,.007,0x89d3ff);
  const halo=new T.Mesh(new T.RingGeometry(.013,.015,40),ink(0xb6e3ff,.94));
  halo.renderOrder=5;group.add(halo);
  const update=s=>{
    const goal=s.goal.slice();
    if(axis>=0){
      for(let i=0;i<3;i++)if(i!==axis)goal[i]=s.point[i];
      const a=goal.slice(),b=goal.slice();a[axis]-=limit;b[axis]+=limit;
      const bar=(pt,d)=>{const q=pt.slice();q[axis===0?2:0]+=d;return q};
      bracket([a,b,bar(a,-.012),bar(a,.012),bar(b,-.012),bar(b,.012)]);
    }
    center.position.fromArray(goal);score.position.fromArray(s.point);
    target.position.fromArray(goal);trace(s.trail);error([s.point,goal]);
    const key=s.key;
    let p=null;
    if(key==='sense')p=s.sensed.slice(0,3);
    else if(key==='hand'||key==='o'||key==='carry'||key==='right'||key==='height')p=s.input.slice(0,3);
    else if(key==='goal')p=s.input.slice(36,39);
    else if(key==='aim')p=s.input.slice(s.phase==='goal'?36:4,s.phase==='goal'?39:7);
    else if(['approach','left','x','slice'].includes(key))p=s.input.slice(4,7);
    else if(key==='insert')p=s.input.slice(36,39);
    // Drawer close and door use mixed vectors of hand and handle entries.
    second.visible=key==='slice'||task==='mw-door-open'&&(key==='left'||key==='right');
    if(second.visible)second.position.fromArray(key==='right'?s.input.slice(4,7):s.input.slice(0,3));
    if(p){sensed.position.fromArray(p);halo.position.fromArray(p)}
    sensed.visible=halo.visible=!!p;
    guide(p?[s.hand,p]:[]);
    command.visible=!!s.target;
    if(s.target)command.position.fromArray(s.target);
    heading(s.target?[s.prior,s.target]:[]);
  };
  return {update,group,billboard(){halo.quaternion.copy(camera.quaternion)}};
}

// Fit the actual reset and goal to the usable viewport. The shot then stays
// fixed. An approaching hand or a moving handle cannot drag the camera.
function frameStart(camera,center,width,s,task){
  const pos=camera.position;
  camera.lookAt(center);
  const inverse=camera.quaternion.clone().invert();
  const guide=s.goal.slice();
  if(task.includes('window'))guide[1]=s.point[1];
  const points=[s.hand,s.tcp,s.point,s.object,guide];
  if(task==='mw-door-open')points.push([guide[0]+.08,guide[1]-.05,s.point[2]]);
  const local=points.map(x=>new T.Vector3(...x).sub(center).applyQuaternion(inverse));
  const half=Math.tan(camera.fov*Math.PI/360);
  const slope=[half*camera.aspect,half];
  // Keep the title, controls and output meter clear of the working area.
  const bounds=width<=530?[[-.82,1-204/Math.max(260,width)],[-.38,.59]]:[[-.79,.71],[-.53,.68]];
  const origin=pos.distanceTo(center);
  let distance=origin;
  const offsets=[];
  for(const axis of [0,1]){
    const [lo,hi]=bounds[axis],f=slope[axis];
    const lower=Math.max(...local.map(v=>v.getComponent(axis)+.013+v.z*f*hi));
    const upper=Math.min(...local.map(v=>v.getComponent(axis)-.013+v.z*f*lo));
    distance=Math.max(distance,(lower-upper)/(f*(hi-lo)));
    offsets.push(d=>Math.max(lower-d*f*hi,Math.min(upper-d*f*lo,0)));
  }
  const delta=new T.Vector3(offsets[0](distance),offsets[1](distance),0).applyQuaternion(camera.quaternion);
  pos.sub(center).setLength(distance);center.add(delta);pos.add(center);
}

export function mwGolfStage(view,initial){
  const {task,zh,groups}=initial.camera;
  const t=(en,cn)=>zh?cn:en;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.008,15);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.className='robot-view';canvas.setAttribute('aria-label',t('Meta-World Sawyer arm. Drag to orbit, scroll to zoom.',
    'Meta-World Sawyer 机械臂。拖动旋转视角，滚动缩放。'));
  const parts=[];
  for(const s of initial.shapes){
    if(groups[s.i]>=3)continue;
    const mesh=new T.Mesh(shape(s,initial.meshes),coating(s));
    mesh.castShadow=s.body!=='tablelink'&&s.color[3]>.65;
    mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
    if(s.body==='tablelink'&&s.type===6)benchGrid(mesh);
    scene.add(mesh);parts.push({mesh,i:s.i,original:mesh.material.color.clone()});
  }
  // The standard gallery mesh stream omits group-3 collision proxies.
  // Restore a hidden jaw box only for a real contact on that very geom.
  for(const s of initial.camera.gripperShapes){
    if(parts.some(x=>x.i===s.i))continue;
    if(s.type!==6)throw Error('Unknown contact geometry');
    const mesh=new T.Mesh(shape(s,initial.meshes),surface(0xeab247));
    mesh.matrixAutoUpdate=false;mesh.visible=false;
    scene.add(mesh);parts.push({mesh,i:s.i,contactOnly:true,original:mesh.material.color.clone()});
  }
  scene.add(new T.HemisphereLight(0xfff8eb,0xc9deff,1.66));
  const sun=new T.DirectionalLight(0xfff5e3,2.38);
  sun.position.set(1.5,-.25,2.5);sun.target.position.set(0,.65,.11);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1,right:1,bottom:-1,top:1,near:.2,far:5});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00013;sun.shadow.normalBias=.0013;
  const fill=new T.DirectionalLight(0xc8e6ff,1.32);fill.position.set(-1.4,.9,.8);
  scene.add(sun,sun.target,fill);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.23;controls.maxDistance=3.65;controls.enablePan=false;
  const overlay=markers(scene,camera,initial.camera);
  const toggle=document.createElement('button'),angle=document.createElement('button');
  angle.type=toggle.type='button';angle.className='fetch-angle';
  toggle.className='mw-layers';toggle.textContent=t('Markers','标记');
  toggle.setAttribute('aria-pressed','true');
  toggle.title=t('Green shows the success region. Amber tracks the scored point. Blue follows the active observation. An amber gripper part is in contact.',
    '绿色为达标范围，橙色跟踪判分点，蓝色跟随正在读取的观测。夹爪接触部位亮起橙光。');
  view.replaceChildren(canvas,toggle,angle);
  const focus={
    'mw-button-press-topdown':[[0,.69,.154],[.66,-.54,.49]],
    'mw-window-open':[[.03,.65,.159],[.42,-.85,.41]],
    'mw-window-close':[[.04,.667,.16],[.39,-.84,.435]],
    'mw-door-open':[[0,.64,.148],[-.77,-.66,.87]],
    'mw-drawer-open':[[0,.711,.133],[.511,-.53,.36]],
    'mw-drawer-close':[[0,.711,.135],[.5,-.525,.36]],
    'mw-peg-insert-side':[[-.11,.565,.122],[.61,-.71,.46]]
  }[task]||[[0,.716,.128],[.54,-.33,.45]];
  const views=[
    [...focus,t('Workbench','操作区')],
    [[0,.433,.233],[1.44,1.1,1.05],t('Full arm','全景')],
    [focus[0],[0,-.004,.95],t('Above','俯视')]
  ];
  let choice=0,manual=false;
  function render(){overlay.billboard();renderer.render(scene,camera)}
  controls.addEventListener('change',render);
  controls.addEventListener('start',()=>{manual=true});
  function resetCamera(){
    manual=false;
    const [at,offset]=views[choice];
    controls.target.fromArray(at);camera.position.fromArray(offset).multiplyScalar(Math.max(1,1.1/camera.aspect));
    camera.position.add(controls.target);
    if(choice===0)frameStart(camera,controls.target,view.clientWidth,initial.sawyer,task);
    controls.update();
    angle.textContent=views[(choice+1)%views.length][2];
    angle.title=t('Switch view to ','切换视角至')+angle.textContent;
    render();
  }
  toggle.onclick=()=>{
    overlay.group.visible=!overlay.group.visible;
    toggle.setAttribute('aria-pressed',String(overlay.group.visible));contacts();render();
  };
  angle.onclick=()=>{choice=(choice+1)%views.length;resetCamera()};
  function home(){choice=0;resetCamera()}
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!manual)resetCamera();else render();
  }
  let latest;
  function contacts(){
    for(const {mesh,i,original,contactOnly} of parts)if(mesh.material.emissive){
      const hit=overlay.group.visible&&latest?.some(x=>x.i===i);
      if(contactOnly)mesh.visible=!!hit;
      if(hit)mesh.material.color.setHex(0x8e5d24);else mesh.material.color.copy(original);
      mesh.material.emissive.setHex(hit?0xffbe28:0);
    }
  }
  function pose(frame){
    const {pos:p,rot:r,sawyer:s}=frame;
    latest=s.touched;contacts();
    for(const {mesh,i} of parts){
      const k=9*i,b=3*i;
      mesh.matrix.set(r[k],r[k+1],r[k+2],p[b],r[k+3],r[k+4],r[k+5],p[b+1],
        r[k+6],r[k+7],r[k+8],p[b+2],0,0,0,1);
      mesh.matrixWorldNeedsUpdate=true;
    }
    overlay.update(s);render();
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();pose(initial);
  return {home,pose,destroy(){
    observer.disconnect();controls.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
    canvas.remove();angle.remove();toggle.remove();
  }};
}
