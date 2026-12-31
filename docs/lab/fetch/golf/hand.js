import * as T from '../../vendor/three.module.min.js';
import {OrbitControls} from '../../vendor/OrbitControls.js';

const mat=(color,metalness=.12,roughness=.44)=>new T.MeshStandardMaterial({color,metalness,roughness});
function model(shape,meshes){
  const {v,f}=meshes[shape.mesh],g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(v,3));
  g.setIndex(new T.BufferAttribute(f,1));g.computeVertexNormals();
  const shell=/distal|proximal|metacarpal|forearm|palm/.test(shape.name);
  return new T.Mesh(g,mat(shell?0xd4e1e6:0x344353,shell?.22:.44));
}
function arrow(color){
  const s=new T.Shape();
  s.moveTo(-.016,-.0033);
  for(const [x,y] of [[.003,-.0033],[.003,-.010],[.019,0],[.003,.010],[.003,.0033],[-.016,.0033]])s.lineTo(x,y);
  s.closePath();
  const mesh=new T.Mesh(new T.ShapeGeometry(s),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  return mesh;
}
function block(){
  const body=new T.Mesh(new T.BoxGeometry(.05,.05,.05),[0xff964f,0x932e19,0xe24a0c,0xf56518,0xf95810,0xb63d19].map(c=>mat(c,.08,.52)));
  const top=arrow(0xfff8ed);top.position.z=.02505;body.add(top);
  const stripe=new T.Mesh(new T.BoxGeometry(.00012,.014,.032),mat(0xfff4e6));
  stripe.position.x=.025;body.add(stripe);
  const edges=new T.LineSegments(new T.EdgesGeometry(body.geometry),new T.LineBasicMaterial({color:0xffad76}));
  body.add(edges);return body;
}
// This cue belongs to the renderer only. Rotate a mint pointer by the
// desired quaternion and translate it with the real block center.
function heading(){
  const g=new T.Group();
  const marker=arrow(0x65f5c3);
  marker.position.set(.050,0,.026);marker.scale.set(.8,.8,1);
  g.add(marker);
  const arc=new T.Mesh(new T.RingGeometry(.039,.040,72,1,-.78,1.56),
    new T.MeshBasicMaterial({color:0x65f5c3,side:T.DoubleSide}));
  arc.position.z=.026;g.add(arc);return g;
}
export function shadowStage(view,initial){
  const {zh}=initial.camera;
  const scene=new T.Scene();
  scene.background=new T.Color(0x172224);
  const camera=new T.PerspectiveCamera(32,1,.004,4);camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';
  const choose=document.createElement('button');choose.type='button';choose.className='fetch-angle';
  view.replaceChildren(canvas,choose);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=.13;orbit.maxDistance=1.12;
  const actors=[],target=heading();
  scene.add(target);
  let object;
  for(const s of initial.shapes){
    if(s.name!=='object'&&(!s.name.startsWith('robot0:V_')||s.type!==7))continue;
    const obj=s.name==='object'?block():model(s,initial.meshes);
    if(s.name==='object')object=obj;
    obj.matrixAutoUpdate=false;obj.castShadow=obj.receiveShadow=true;
    actors.push([s.i,obj]);scene.add(obj);
  }
  if(!object)throw Error('Missing rotation block');
  const table=new T.Mesh(new T.PlaneGeometry(5,5),mat(0x273739,.08,.78));
  table.receiveShadow=true;scene.add(table);
  const grid=new T.GridHelper(3,75,0x44595b,0x44595b);grid.rotation.x=Math.PI/2;
  grid.position.set(1,.89,.00015);grid.material.transparent=true;grid.material.opacity=.4;scene.add(grid);
  scene.fog=new T.FogExp2(0x172224,.64);
  scene.add(new T.HemisphereLight(0xe8f2ff,0xaabdc9,1.45));
  const key=new T.DirectionalLight(0xfff2dd,2.45);
  key.position.set(.72,.52,.84);key.target.position.set(1,.91,.14);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.27,right:.27,top:.27,bottom:-.27,near:.1,far:1.65});
  key.shadow.normalBias=.00035;key.shadow.bias=-.00009;
  scene.add(key,key.target);
  const rim=new T.DirectionalLight(0x9ecaff,1.13);rim.position.set(1,2,.28);scene.add(rim);
  const render=()=>renderer.render(scene,camera);
  function pose(frame){
    const {rot:R,pos:p}=frame;
    for(const [index,obj] of actors){
      const a=index*9,b=index*3;
      obj.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
    }
    const goal=frame.fetch.goal;
    target.position.setFromMatrixPosition(object.matrix);
    target.quaternion.set(goal[4],goal[5],goal[6],goal[3]);render();
  }
  let manual=false,top=false;
  orbit.addEventListener('change',render);
  orbit.addEventListener('start',()=>{manual=true});
  function angle(value){
    top=value;manual=false;
    orbit.target.set(1,.902,.137);
    const direction=top?new T.Vector3(0,.00001,1):new T.Vector3(.42,.66,1);
    camera.position.copy(orbit.target).addScaledVector(direction.normalize(),.565*Math.max(1,.94/camera.aspect));
    orbit.update();render();
    choose.textContent=zh?(top?'斜视':'俯视'):(top?'Tilt view':'Top view');
  }
  choose.onclick=()=>angle(!top);
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(manual)render();else angle(top);
  }
  pose(initial);
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  return {pose,home:()=>angle(false),destroy(){
    observer.disconnect();orbit.removeEventListener('change',render);orbit.dispose();
    scene.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();
      if(o.material)for(const m of [].concat(o.material))m.dispose()});
    renderer.dispose();renderer.forceContextLoss();canvas.remove();choose.remove();
  }};
}
