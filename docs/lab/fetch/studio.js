import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const PI=Math.PI;
const vec=(...v)=>new T.Vector3(...v);
const surface=(color,roughness=.54,metalness=.06)=>new T.MeshStandardMaterial({color,roughness,metalness});
const ink=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity>=1});

function geometry(shape,meshes){
  const [r,h,z]=shape.size;
  if(shape.type===6)return new T.BoxGeometry(2*r,2*h,2*z);
  if(shape.type===5)return new T.CylinderGeometry(r,r,2*h,56).rotateX(PI/2);
  if(shape.type!==7)throw Error('Unknown Fetch geometry');
  const {v,f}=meshes[shape.mesh],g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(v,3));
  g.setIndex(new T.BufferAttribute(f,1));
  g.computeVertexNormals();
  return g;
}

function finish(name){
  if(name==='table0')return surface(0x243336,.77);
  if(name==='object0')return surface(0xff580d,.32);
  if(/finger|laser|wrist_roll|head_pan|base_link|estop/.test(name))return surface(0x293840,.48,.23);
  if(/forearm_roll|shoulder_pan|wrist_flex|head_tilt/.test(name))return surface(0x2e83ba,.4,.16);
  return surface(0xf0f0e9,.38,.14);
}

function lines(parent,points,color,opacity){
  const g=new T.BufferGeometry().setFromPoints(points);
  const m=new T.LineBasicMaterial({color,opacity,transparent:true,depthWrite:false});
  const o=new T.LineSegments(g,m);
  parent.add(o);return o;
}

function decorateTable(mesh,[x,y,z]){
  // BoxGeometry's +Z face is the work surface. Reuse it to avoid depth
  // artifacts from a second coplanar face when the camera zooms out.
  const side=mesh.material;
  mesh.material=[side,side,side,side,surface(0x365256,.82),side];
  const points=[];
  for(let i=.05;i<2*x-.0001;i+=.05)points.push(vec(i-x,-y,z+.00065),vec(i-x,y,z+.00065));
  for(let j=.05;j<2*y-.0001;j+=.05)points.push(vec(-x,j-y,z+.00065),vec(x,j-y,z+.00065));
  lines(mesh,points,0xb5d4cf,.115);
  const rim=new T.Mesh(new T.BoxGeometry(2*x+.001,2*y+.001,.006),surface(0x74918e,.45,.28));
  rim.position.z=z-.022;mesh.add(rim);
  const ticks=[];
  for(let i=0;i<=Math.round(2*x/.025);i++){
    const xx=-x+i*.025,len=i%4===0?.019:.009;
    ticks.push(vec(xx,-y,z+.0009),vec(xx,-y+len,z+.0009));
  }
  lines(mesh,ticks,0xc5dddc,.65);
}

function decorateObject(mesh,slide){
  if(slide){
    const ring=new T.Mesh(new T.TorusGeometry(.017,.0018,8,52),ink(0xffdc89));
    ring.position.z=.0201;mesh.add(ring);
    const dot=new T.Mesh(new T.CircleGeometry(.005,18),ink(0xffefb8));
    dot.position.z=.02015;mesh.add(dot);
  }else{
    const edges=new T.LineSegments(new T.EdgesGeometry(mesh.geometry),
      new T.LineBasicMaterial({color:0xffb674,transparent:true,opacity:.72}));
    mesh.add(edges);
  }
}

function goalAndTrail(scene,where){
  const center=vec(...where),goal=new T.Group();goal.position.copy(center);scene.add(goal);
  const halo=ink(0x53efbb,.105),outline=ink(0x75ffd2,.8);
  goal.add(new T.Mesh(new T.SphereGeometry(.05,44,28),halo));
  for(const [a,b] of [[0,0],[PI/2,0],[0,PI/2]]){
    const ring=new T.Mesh(new T.TorusGeometry(.05,.00145,8,60),outline);
    ring.rotation.set(a,b,0);goal.add(ring);
  }
  goal.add(new T.Mesh(new T.SphereGeometry(.004,12,12),ink(0xb9fada)));
  const foot=new T.Mesh(new T.RingGeometry(.0475,.05,64),ink(0x68e0af,.5));
  foot.position.set(center.x,center.y,.40036);scene.add(foot);
  if(center.z>.46){
    const down=new T.Line(new T.BufferGeometry().setFromPoints([center,foot.position]),
      new T.LineDashedMaterial({color:0x65ecbe,dashSize:.013,gapSize:.009,opacity:.7,transparent:true}));
    down.computeLineDistances();scene.add(down);
  }
  const trace=new T.BufferGeometry(),v=new T.BufferAttribute(new Float32Array(51*3),3);
  trace.setAttribute('position',v);trace.setDrawRange(0,0);
  const history=new T.Line(trace,new T.LineBasicMaterial({color:0xffaf57,transparent:true,opacity:.9}));
  history.frustumCulled=false;scene.add(history);
  return function update({trail,goal:g,ok}){
    center.fromArray(g);goal.position.copy(center);
    foot.position.set(g[0],g[1],.40036);
    for(let i=0;i<trail.length;i++)v.setXYZ(i,...trail[i]);
    trace.setDrawRange(0,trail.length);v.needsUpdate=true;
    halo.opacity=ok?.23:.105;outline.opacity=ok?1:.8;
  };
}

export function fetchStage(view,initial){
  const {task,zh,goal}=initial.camera,slide=task==='slide';
  const scene=new T.Scene();
  scene.background=new T.Color(0x182425);
  scene.fog=new T.FogExp2(0x182425,.068);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';
  const choose=document.createElement('button');choose.type='button';choose.className='fetch-angle';
  view.replaceChildren(canvas,choose);
  const camera=new T.PerspectiveCamera(33,1,.006,20);camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.21;controls.maxDistance=6;controls.maxPolarAngle=PI*.502;
  const actors=[];
  for(const shape of initial.shapes){
    if(shape.body==='robot0:mocap'||!shape.type)continue;
    const mesh=new T.Mesh(geometry(shape,initial.meshes),finish(shape.body));
    mesh.name=shape.body;
    if(shape.body==='table0')decorateTable(mesh,shape.size);
    if(shape.body==='object0')decorateObject(mesh,slide);
    mesh.matrixAutoUpdate=false;mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);actors.push([shape.i,mesh]);
  }
  const updateGoal=goalAndTrail(scene,goal);
  const floor=new T.Mesh(new T.PlaneGeometry(24,24),surface(0x1b2729,.92));
  floor.position.z=-.0005;floor.receiveShadow=true;scene.add(floor);
  const grid=new T.GridHelper(3.8,19,0x687675,0x687675);
  grid.rotation.x=PI/2;grid.position.set(1,.75,0);
  grid.material.transparent=true;grid.material.opacity=.13;scene.add(grid);
  scene.add(new T.HemisphereLight(0xfff6eb,0xa7bacf,1.45));
  const key=new T.DirectionalLight(0xfff7ed,2.32);
  key.position.set(2.3,-.23,3.8);key.target.position.set(.92,.72,.25);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.43,right:1.43,top:1.43,bottom:-1.43,near:.3,far:6});
  key.shadow.normalBias=.0012;key.shadow.bias=-.00016;
  scene.add(key,key.target);
  const rim=new T.DirectionalLight(0xb8e0ff,1.38);
  rim.position.set(-.5,1.12,.64);scene.add(rim);
  const render=()=>renderer.render(scene,camera);
  let manual=false,preset=0;
  controls.addEventListener('change',render);
  controls.addEventListener('start',()=>{manual=true});
  function pose(frame){
    const R=frame.rot,p=frame.pos;
    for(const [id,obj] of actors){
      const a=9*id,b=3*id;
      obj.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
    }
    updateGoal(frame.fetch);render();
  }

  const initialObject=vec(...initial.fetch.point);
  const wrist=initial.shapes.find(s=>s.body==='robot0:gripper_link');
  const gripper=vec().fromArray(initial.pos,wrist.i*3);
  const anchors=[];
  function limits(){
    for(const [,obj] of actors){
      obj.geometry.computeBoundingBox();
      const {min,max}=obj.geometry.boundingBox;
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
        anchors.push(vec(x,y,z).applyMatrix4(obj.matrix));
    }
  }
  function setAngle(which){
    preset=which;manual=false;
    for(const [,mesh] of actors){
      if(!mesh.name.startsWith('robot0:'))continue;
      const ghost=which===2;
      if(mesh.material.transparent===ghost)continue;
      mesh.material.transparent=ghost;mesh.material.opacity=ghost?.19:1;
      mesh.material.depthWrite=!ghost;mesh.material.needsUpdate=true;
      mesh.castShadow=!ghost;
    }
    const center=vec(...goal),aim=initialObject.clone().lerp(center,.5);
    let bounds,dir,min;
    if(which===0){
      aim.set(slide?1.005:.85,.75,.51);
      dir=vec(slide?.34:.77,-1,.44).normalize();min=2.16;
      bounds=anchors;
    }else{
      const top=which===2;
      dir=top?vec(0,-.001,1).normalize():vec(slide?.16:task==='push'?-.32:1,-1,slide?.7:task==='push'?.85:.53).normalize();
      if(!top)aim.z+=.071;
      const hand=gripper;
      min=top?(slide?1.31:.91):(slide?1.27:1);
      bounds=[initialObject,center,hand].flatMap(p=>{
        const out=[];
        for(const x of [-.103,.103])for(const y of [-.12,.12])for(const z of [-.055,.07])out.push(vec(p.x+x,p.y+y,p.z+z));
        return out;
      });
    }
    const right=vec().crossVectors(camera.up,dir).normalize();
    const vertical=vec().crossVectors(dir,right);
    const slope=Math.tan(camera.fov*PI/360);
    let distance=min;
    for(const v of bounds){
      const p=v.clone().sub(aim);
      const w=Math.abs(p.dot(right))/(slope*camera.aspect),h=Math.abs(p.dot(vertical))/slope;
      distance=Math.max(distance,p.dot(dir)+1.1*Math.max(w,h));
    }
    controls.target.copy(aim);camera.position.copy(aim).addScaledVector(dir,distance);
    camera.lookAt(aim);controls.update();render();
    choose.textContent=(zh?['近景','俯视','全景']:['Close-up','Top view','Full view'])[which];
    choose.title=zh?'切换相机视角':'Switch camera view';
  }
  choose.onclick=()=>setAngle((preset+1)%3);
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(manual)render();else setAngle(preset);
  }
  pose(initial);limits();
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  return {pose,home:()=>setAngle(0),destroy(){
    observer.disconnect();controls.removeEventListener('change',render);controls.dispose();
    scene.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();Array.isArray(o.material)?new Set(o.material).forEach(m=>m.dispose()):o.material?.dispose()});
    renderer.dispose();renderer.forceContextLoss();canvas.remove();choose.remove();
  }};
}
