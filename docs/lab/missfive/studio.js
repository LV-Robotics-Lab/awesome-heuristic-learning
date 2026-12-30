import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {primitive} from './sensor.js';

const vector=(x,y,z)=>new T.Vector3(x,y,z);
function matrix(m,p,r,i=0){
  const j=i*9,k=i*3;
  m.matrix.set(r[j],r[j+1],r[j+2],p[k],r[j+3],r[j+4],r[j+5],p[k+1],
    r[j+6],r[j+7],r[j+8],p[k+2],0,0,0,1);
  m.matrixAutoUpdate=false;
  m.matrixWorldNeedsUpdate=true;
}
function guides(){
  const points=[];
  for(const x of [-.111,-.037,.037,.111]){
    for(const a of [-1,1])for(const b of [-1,1]){
      const corner=vector(x+.022*a,-.07+.029*b,.00012);
      points.push(corner,corner.clone().add(vector(-a*.007,0,0)));
      points.push(corner,corner.clone().add(vector(0,-b*.007,0)));
    }
  }
  return new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color:0x3c6261,transparent:true,opacity:.81}));
}

// Presentation only. Live.see() has its own geometry, lighting and lens.
// Every hand segment and every free object below uses the live MJCF transform.
export function studio(view,_id,initial){
  const {bodies,geoms}=initial.rig,task=initial.camera.scene;
  const cube=task==='cube',buds=task==='earbuds',pens=task==='pens';
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-.3,.3,.3,-.3,.015,3.5);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  view.prepend(canvas);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const groups=bodies.map(()=>{
    const g=new T.Group();scene.add(g);return g;
  });
  const light=new T.DirectionalLight(0xfff3dc,2.3);
  light.position.set(-.42,-.38,1.2);
  light.castShadow=true;
  light.shadow.mapSize.set(1024,1024);
  light.shadow.bias=-.00016;
  light.shadow.normalBias=.00027;
  Object.assign(light.shadow.camera,{left:-.48,right:.48,top:.5,bottom:-.5,near:.3,far:2});
  light.shadow.camera.updateProjectionMatrix();
  const sky=new T.HemisphereLight(0xecf7ff,0x899fa9,1.72);
  sky.position.set(0,0,1);
  const back=new T.DirectionalLight(0xd8eeff,1.4);
  back.position.set(.4,.68,.3);
  scene.add(light,sky,back);
  const frame=new T.Mesh(new T.BoxGeometry(.544,.408,.015),
    new T.MeshStandardMaterial({color:0x283a41,roughness:.57,metalness:.28}));
  frame.position.z=-.00755;scene.add(frame);
  for(const geom of geoms){
    const {rgba,name}=geom;
    if(!rgba[3])continue;
    const arm=name.startsWith('arm'),table=name==='table';
    const color=new T.Color().setRGB(...rgba.slice(0,3),T.SRGBColorSpace);
    if(table)color.set(0xc5cabc);
    if(arm&&name.endsWith('pad'))color.set(0x182429);
    const material=new T.MeshStandardMaterial({color,metalness:arm?.22:.015,
      roughness:arm?.38:table?.87:.57,transparent:rgba[3]<1,opacity:rgba[3]});
    const mesh=new T.Mesh(primitive(geom),material);
    mesh.receiveShadow=true;
    mesh.castShadow=!table&&name!=='line';
    matrix(mesh,geom.pos,geom.mat);
    groups[geom.body].add(mesh);
  }
  if(task==='letters'||task==='shoves')scene.add(guides());
  const arrow=new T.ArrowHelper(vector(0,1,0),vector(0,0,0),.065,0xf16a30,.018,.013);
  arrow.visible=false;scene.add(arrow);
  const controls=new OrbitControls(camera,canvas);
  controls.minZoom=.47;controls.maxZoom=5.4;
  controls.maxPolarAngle=Math.PI*.487;
  controls.zoomToCursor=true;
  const draw=()=>renderer.render(scene,camera);
  const center=vector(0,.004,pens?.091:buds?.044:.101);
  if(cube){
    const i=bodies.indexOf('cube')*3;
    center.set(initial.pos[i],initial.pos[i+1],.056);
  }
  function home(){
    camera.position.copy(center).add(cube?vector(.34,-1,.65):
      pens?vector(.22,-.98,.98):buds?vector(.1,-.65,1):vector(.052,-.63,1));
    camera.zoom=1;
    controls.target.copy(center);
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function resize(){
    const {clientWidth:w,clientHeight:h}=view;
    if(!w||!h)return;
    const ratio=w/h;
    const height=Math.max(cube?.244:buds?.376:pens?.55:.555,
      (cube?.292:buds?.46:pens?.615:.612)/ratio);
    camera.top=height/2;camera.bottom=-camera.top;
    camera.right=height*ratio/2;camera.left=-camera.right;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setSize(w,h,false);
    draw();
  }
  function pose({pos,rot,five}){
    groups.forEach((g,i)=>matrix(g,pos,rot,i));
    const push=five.force;
    arrow.visible=!!push;
    if(push){
      const k=3*bodies.indexOf(push.name);
      arrow.position.set(pos[k],pos[k+1],pos[k+2]+.025);
      arrow.setDirection(vector(push.x,push.y,0).normalize());
    }
    draw();
  }
  controls.addEventListener('change',draw);
  canvas.addEventListener('dblclick',home);
  const observer=new ResizeObserver(resize);
  observer.observe(view);
  home();resize();pose(initial);
  return {pose,home,destroy(){
    observer.disconnect();
    controls.removeEventListener('change',draw);controls.dispose();
    canvas.removeEventListener('dblclick',home);
    scene.traverse(item=>{item.geometry?.dispose();item.material?.dispose()});
    light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
