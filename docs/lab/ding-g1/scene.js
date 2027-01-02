import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {assets} from '../boneseed/source.js';
import {spec} from './assets.js';
import {verified} from '../upstream.js';

// Body numbers are those of the 29-DOF G1, including world and floating pelvis.
// Both viewports use MuJoCo poses. The reference never advances the plant.
function attach(scene,{scene:{parts},buf},xml){
  const links=Array.from({length:31},()=>new T.Group());
  const shell=new T.MeshStandardMaterial({color:0xf1f5f8,metalness:.22,roughness:.43});
  const dark=new T.MeshStandardMaterial({color:0x253241,metalness:.29,roughness:.55});
  const visor=new T.MeshStandardMaterial({color:0x162332,metalness:.44,roughness:.25});
  const place=(k,geo,material)=>{
    const mesh=new T.Mesh(geo,material);
    mesh.castShadow=true;
    links[k].add(mesh);
    return mesh;
  };
  let p=0;
  for(const [k,name,black,offset,n,m] of parts){
    const vertices=new Float32Array(buf,p,n*3);p+=12*n;
    const triangles=new Uint16Array(buf,p,m*3);p=(p+6*m+3)&~3;
    if(name.includes('rubber_hand'))continue;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(vertices,3));
    geo.setIndex(new T.BufferAttribute(triangles,1));
    geo.translate(...offset);geo.computeVertexNormals();
    place(k,geo,name==='head_link.STL'?visor:black?dark:shell);
  }
  if(p!==buf.byteLength)throw Error('Invalid G1 surface sizes');
  const hand=[...xml.querySelectorAll('geom[name*="_inspire_"]')].filter(g=>/(_vis|palm_collision)$/.test(g.getAttribute('name')));
  if(hand.length!==6)throw Error('Expected two Inspire rigid hands');
  for(const g of hand){
    const nums=k=>g.getAttribute(k).trim().split(/\s+/).map(Number);
    const [radius,half]=nums('size'),[w,x,y,z]=nums('quat');
    const geo=new T.CapsuleGeometry(radius,2*half,8,18).rotateX(Math.PI/2);
    const mesh=place(g.getAttribute('name').startsWith('left')?23:30,geo,dark);
    mesh.position.fromArray(nums('pos'));mesh.quaternion.set(x,y,z,w).normalize();
  }
  scene.add(...links);
  return value=>{
    for(let k=1;k<links.length;k++){
      const j=93+k*4;
      links[k].position.fromArray(value,3*k);
      links[k].quaternion.set(value[j+1],value[j+2],value[j+3],value[j]);
    }
  };
}
async function model(signal){
  const r=await fetch(new URL('./model.xml?v='+spec.hashes['model.xml'].slice(0,10),import.meta.url),{signal});
  const data=await verified(await r.arrayBuffer(),spec.hashes['model.xml']);
  return new DOMParser().parseFromString(new TextDecoder().decode(data),'application/xml');
}
export async function scene(canvas,signal){
  const [surfaces,xml]=await Promise.all([assets(signal),model(signal)]);
  if(signal.aborted)return;
  const scene=new T.Scene(),pose=attach(scene,surfaces,xml);
  scene.background=new T.Color(0xdde7ea);
  scene.fog=new T.FogExp2(0xdde7ea,.13);
  const renderer=new T.WebGLRenderer({antialias:true,canvas,alpha:false,powerPreference:'low-power'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.autoClear=false;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,28);
  camera.up.set(0,0,1);
  const ctl=new OrbitControls(camera,canvas);
  ctl.enablePan=false;ctl.minZoom=.62;ctl.maxZoom=3.5;
  ctl.maxPolarAngle=Math.PI*.50;ctl.minPolarAngle=.17;
  const key=new T.DirectionalLight(0xfffbef,2.1);
  key.position.set(1.6,-2.4,4.0);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.25,far:8});
  key.shadow.bias=-.00032;key.shadow.normalBias=.007;
  const rim=new T.DirectionalLight(0xeffaff,1.9);rim.position.set(-2,1.8,2.4);
  const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0xb0c3c6,roughness:.95}));
  floor.receiveShadow=true;floor.position.z=-.001;
  const grid=new T.GridHelper(22,88,0x90a6a7,0x99aaab);
  grid.material.transparent=true;grid.material.opacity=.38;
  grid.rotation.x=Math.PI/2;grid.position.z=.0005;
  scene.add(key,rim,new T.HemisphereLight(0xe7f5ff,0xc8cedb,1.25),floor,grid);
  const ring=new T.Mesh(new T.RingGeometry(.070,.079,56),new T.MeshBasicMaterial({transparent:true,opacity:.94,depthTest:false}));
  ring.renderOrder=10;
  scene.add(ring);
  let frame,mode,painting=false;
  function center(){
    const x=(frame.q[0]+frame.target[3])/2,y=(frame.q[1]+frame.target[4])/2;
    return new T.Vector3(x,y,.69);
  }
  function home(){
    if(!frame)return;
    painting=true;
    ctl.target.copy(center());
    camera.position.copy(ctl.target).add(mode==='demo'?new T.Vector3(3.0,-2.2,.8):new T.Vector3(-1.4,-3.8,.74));
    camera.zoom=1;camera.updateProjectionMatrix();
    ctl.update();painting=false;
    draw();
  }
  function draw(){
    if(!frame||painting||signal.aborted)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,half=Math.floor(w/2);
    if(!half||!h)return;
    painting=true;
    const aim=center();
    camera.position.add(aim.clone().sub(ctl.target));
    ctl.target.copy(aim);ctl.update();
    const zoom=Math.max(.95,.61*h/half);
    camera.left=-zoom*half/h;camera.right=-camera.left;
    camera.top=zoom;camera.bottom=-zoom;camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    for(const i of [0,1]){
      const b=i?frame.body:frame.target,k=(frame.plan.watch+2)*3;
      pose(b);
      ring.position.fromArray(b,k);ring.quaternion.copy(camera.quaternion);
      ring.material.color.set(i?0xe4511e:0x008774);
      renderer.setViewport(i*half,0,i?w-half:half,h);renderer.setScissor(i*half,0,i?w-half:half,h);
      renderer.clear();renderer.render(scene,camera);
    }
    painting=false;
  }
  function resize(){
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    draw();
  }
  ctl.addEventListener('change',draw);
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  signal.addEventListener('abort',()=>{
    ro.disconnect();ctl.dispose();key.shadow.dispose();
    const materials=new Set();
    scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)});
    for(const m of materials)m.dispose();
    renderer.dispose();
  },{once:true});
  return {home,show(s,clip){
    const prior=frame;frame=s;
    if(mode!==clip){mode=clip;home()}
    else if(prior?.body!==frame.body||prior?.target!==frame.target)draw();
  }};
}
