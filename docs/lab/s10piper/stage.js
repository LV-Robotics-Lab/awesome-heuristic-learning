import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function dispose(root){
  const geometries=new Set(),materials=new Set();
  root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material)});
  geometries.forEach(g=>g.dispose());
  materials.forEach(m=>{m.map?.dispose();m.dispose()});
  root.clear();
}
function place(o,p,q,i=0){
  o.position.fromArray(p,i);
  o.quaternion.set(q[1],q[2],q[3],q[0]);
  return o;
}
const steel=color=>new T.MeshStandardMaterial({color,roughness:.58,metalness:.19});
function box(parent,xyz,size,mat){
  const m=new T.Mesh(new T.BoxGeometry(...size),mat);
  m.position.fromArray(xyz);m.receiveShadow=true;parent.add(m);return m;
}

// All collision surfaces are in the MuJoCo world. Survey markings are drawn
// on the top faces only. They never enter an observation or a contact pair.
function terrain(group,floor){
  dispose(group);
  const edge=new T.MeshBasicMaterial({color:0xe4ae70});
  const mid=new T.MeshBasicMaterial({color:0xb2c7be,transparent:true,opacity:.5});
  const lines=new T.MeshBasicMaterial({color:0x849eaa,transparent:true,opacity:.23});
  const slab=steel(0x49606a),other=steel(0x536b76);
  for(const [i,b] of floor.entries()){
    const [x,y,z]=b.half,m=place(new T.Group(),b.pos,b.quat);
    group.add(m);
    const block=box(m,[0,0,0],[2*x,2*y,2*z],i%2?slab:other);
    block.castShadow=true;
    for(const sign of [-1,1]){
      box(m,[sign*(x-.007),0,z+.0005],[.012,2*y,.001],edge);
      box(m,[0,sign*.48,z+.0007],[2*x-.026,.008,.001],mid);
    }
    for(let j=-4;j<=4;j++)box(m,[0,j*.25,z+.0001],[2*x-.026,.001,.0002],lines);
    for(let j=.25;j<2*x-.02;j+=.25)box(m,[j-x,0,z+.0001],[.001,2*y,.0002],lines);
  }
}
function robot(scene,shapes){
  const bodies=Array.from({length:31},()=>new T.Group());
  const rim=new T.MeshBasicMaterial({color:0xff7842});
  for(const b of shapes){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(b.position,3));
    g.setIndex(new T.BufferAttribute(b.index,1));
    g.computeVertexNormals();
    const wheel=b.name.endsWith('_wheel');
    const mat=steel(new T.Color().fromArray(b.color).convertSRGBToLinear());
    if(wheel){mat.color.multiplyScalar(.47);mat.roughness=.94}
    const mesh=place(new T.Mesh(g,mat),b.pos,b.quat);
    mesh.castShadow=mesh.receiveShadow=true;
    bodies[b.body].add(mesh);
    // A witness mark rotates with each hub, even while the wheels slip.
    if(wheel){
      const side=b.name[1]==='l'?1:-1;
      const mark=new T.Mesh(new T.RingGeometry(.047,.057,24,1,0,1.14),rim);
      mark.position.y=.022*side;
      mark.rotation.x=-Math.PI/2*side;
      bodies[b.body].add(mark);
    }
  }
  scene.add(...bodies);
  return bodies;
}

export function stage(canvas,shapes,signal){
  const scene=new T.Scene();
  scene.background=new T.Color(0x192423);
  scene.fog=new T.FogExp2(0x192423,.128);
  const camera=new T.PerspectiveCamera(35,1,.01,50);
  camera.up.set(0,0,1);camera.position.set(1,-2,.91);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.32;controls.maxDistance=9;
  controls.maxPolarAngle=1.57;
  const light=new T.DirectionalLight(0xfff5e5,2.38);
  light.castShadow=true;light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-1.65,right:1.65,bottom:-1.65,top:1.65,near:.2,far:10});
  light.shadow.bias=-.00032;light.shadow.normalBias=.0025;
  const fill=new T.DirectionalLight(0xbbdcff,1.44);
  fill.position.set(-3,1.7,2.5);
  const sky=new T.HemisphereLight(0xe0efff,0x867868,1.45);
  sky.position.set(0,0,1);
  scene.add(sky,light,light.target,fill);
  const ground=new T.Mesh(new T.PlaneGeometry(40,40),steel(0x273735));
  ground.receiveShadow=true;
  const grid=new T.GridHelper(20,80,0x526762,0x3e504e);
  grid.rotation.x=Math.PI/2;grid.position.z=.0004;
  const course=new T.Group();
  scene.add(ground,grid,course);
  const body=robot(scene,shapes),target=new T.Vector3(),delta=new T.Vector3();
  let last=null,mode='track',lesson='',dirty=false,scheduled=0;
  function draw(){
    if(!signal.aborted&&last&&!scheduled)scheduled=requestAnimationFrame(()=>{
      scheduled=0;if(!signal.aborted)renderer.render(scene,camera);
    });
  }
  function look(reset){
    if(!last)return;
    const b=body[1].position;
    const climb=lesson==='ascent',down=lesson==='descent',side=mode==='side',all=mode==='wide';
    const slope=lesson.startsWith('ramp');
    const arm=['reach','carry'].includes(lesson);
    const turn=['left','right','cw','ccw'].includes(lesson);
    const scale=Math.max(1,1.5/camera.aspect);
    if(all&&(climb||down||slope))target.set(slope?1.95:1.23,0,slope?.71:.51);
    else if(all&&!turn)target.set(lesson==='backward'?-.51:arm&&lesson==='reach'?0:.54,0,.3);
    else target.copy(b).add(new T.Vector3(turn?0:.075,0,arm?.11:.028));
    camera.position.add(delta.subVectors(target,controls.target));
    controls.target.copy(target);
    if(reset||dirty){
      const d=side?[.02,-1.93,.14]:all?[.08,slope?-5.45:climb||down?-3.8:-2.7,1.57]:
        turn?[1.09,-.71,1.68]:arm?[.66,-1.23,.65]:[climb?1.02:-.59,-1.76,.84];
      camera.position.copy(target).addScaledVector(delta.fromArray(d),scale);
      dirty=false;
    }
    light.target.position.copy(b);light.position.copy(b).add(new T.Vector3(.9,-2.4,4.4));
    controls.update();draw();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();look(true);
  }
  controls.addEventListener('change',draw);
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);
  resize();
  signal.addEventListener('abort',()=>{
    resizeObserver.disconnect();cancelAnimationFrame(scheduled);
    controls.dispose();light.shadow.dispose();dispose(scene);renderer.dispose();
  },{once:true});
  return {
    start(id,boxes){
      if(id!==lesson){dirty=true;lesson=id}
      terrain(course,boxes);last=null;
    },
    camera(name){mode=name;look(true)},
    pose(p){
      if(!p||p===last)return;
      last=p;
      for(let i=1;i<body.length;i++){
        const b=body[i],offset=93+i*4;
        b.position.fromArray(p,i*3);
        b.quaternion.set(p[offset+1],p[offset+2],p[offset+3],p[offset]);
      }
      look(false);
    }
  };
}
