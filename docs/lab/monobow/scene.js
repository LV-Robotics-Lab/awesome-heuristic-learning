import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function grain(){
  const c=document.createElement('canvas');c.width=256;c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#d89a59';g.fillRect(0,0,256,512);
  for(let i=-10;i<272;i++){
    g.strokeStyle=i%9===0?'#55220b35':i%4===0?'#f6dfb04e':'#5d2c130f';
    g.beginPath();
    for(let j=0;j<=512;j+=4)g.lineTo(i+2*Math.sin(j*.026+i*.077)+.55*Math.sin(i*.43+j*.019),j);
    g.stroke();
  }
  const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;return m;
}

export function studio(canvas,shapes,signal){
  const scene=new T.Scene();
  scene.background=new T.Color(0x1e2b31);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const camera=new T.PerspectiveCamera(33,1,.002,9);camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.045;orbit.maxDistance=2.2;orbit.maxPolarAngle=1.54;orbit.enablePan=false;
  const sun=new T.DirectionalLight(0xfff1d9,2.7),rim=new T.DirectionalLight(0xbadaf8,1.8);
  sun.position.set(.4,-.48,1.2);rim.position.set(-.3,.8,1.15);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-.85,right:.85,bottom:-.86,top:.86,near:.1,far:3});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00015;sun.shadow.normalBias=.00095;
  scene.add(sun,rim,new T.HemisphereLight(0xf5fcff,0x9aa8ad,1.6));
  const mat=(color,metalness=.2,roughness=.43)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const porcelain=mat(0xe5ebe9),black=mat(0x23303c,.53),metal=mat(0xa8bbc3,.72,.29);
  const amber=mat(0xff6933),ebony=mat(0x241b1c),glow=mat(0xffda7e);
  const maple=mat(0xdbab86,.06);maple.map=grain();
  const group=(base,x,y,z)=>{
    const g=new T.Group();base.add(g);g.position.set(x,y,z);return g;
  };
  const upper=group(scene,-.53,.255,.34),lower=group(upper,.3,0,.06);
  const wrist=group(lower,.3,0,0),carriage=group(wrist,0,0,0);
  const bodies=[scene,upper,lower,wrist,carriage];
  function put(g,shape,m,x,y,z){
    const obj=new T.Mesh(shape,m);obj.position.set(x,y,z);
    obj.castShadow=true;obj.receiveShadow=true;g.add(obj);return obj;
  }
  const materials={bench:mat(0x23333b,.08,.82),resonator:maple,fingerboard:ebony,nut:metal,bridge:mat(0xdfbb79),
    string:metal,post:black,upper_link:porcelain,lower_link:porcelain,elbow_bearing:black,wrist_hub:black,slider:metal,
    grip:amber,stick:mat(0x7a3414),tip:black,hair:glow};
  const geoms={};
  for(const {name,type,size,position,rotation:q,body} of shapes){
    const [r,h,z]=size;
    const shape=type===6?new T.BoxGeometry(2*r,2*h,2*z):
      (type===3?new T.CapsuleGeometry(r,2*h,8,28):new T.CylinderGeometry(r,r,2*h,40)).rotateX(Math.PI/2);
    const obj=put(bodies[body],shape,materials[name],...position);
    obj.quaternion.set(q[1],q[2],q[3],q[0]);geoms[name]=obj;
  }
  const cylinder=(base,x,y,z,r,h,m)=>put(base,new T.CylinderGeometry(r,r,h,40).rotateX(Math.PI/2),m,x,y,z);
  const box=(base,x,y,z,a,b,c,m)=>put(base,new T.BoxGeometry(a,b,c),m,x,y,z);
  // Cosmetic fixtures are kept outside the collision model.
  cylinder(scene,-.53,.255,.014,.101,.028,metal);
  cylinder(scene,-.53,.255,.285,.071,.009,amber);
  for(let j=0;j<8;j++){
    const a=j*Math.PI/4;
    cylinder(scene,-.53+Math.cos(a)*.086,.255+Math.sin(a)*.086,.03,.006,.006,black);
  }
  for(const [base,r] of [[upper,.057],[lower,.046],[wrist,.0365]]){
    cylinder(base,0,0,0,r,.082,porcelain);
    cylinder(base,0,0,.038,r+.0008,.009,amber);
    cylinder(base,0,0,.046,r*.84,.01,black);
    cylinder(base,0,0,.051,r*.56,.002,metal);
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2;
      cylinder(base,Math.cos(a)*r*.70,Math.sin(a)*r*.70,.052,.0025,.003,metal);
    }
  }
  for(const base of [upper,lower]){
    const r=base===upper?.036:.031;
    box(base,.15,0,r-.0003,.133,.012,.002,black);
    box(base,.096,0,r+.0009,.021,.011,.001,amber);
  }
  for(const x of [-.063,.063]){
    const hole=cylinder(scene,x,-.096,.1131,.012,.0005,ebony);hole.position.z=.1142;hole.scale.y=3.75;
    cylinder(scene,x,-.102,.043,.019,.086,black);
  }
  box(scene,0,.182,.127,.035,.047,.047,ebony);
  box(scene,0,-.09,.1135,.19,.336,.001,maple);
  const marker=put(scene,new T.TorusGeometry(.009,.0012,8,34),new T.MeshBasicMaterial({color:0xff7b42}),0,0,.193);
  marker.castShadow=marker.receiveShadow=false;
  const stringZ=geoms.string.position.z;
  let mode='arm';
  function render(){renderer.render(scene,camera)}
  function cameraPose(){
    const close=mode==='contact',top=mode==='top';
    orbit.target.set(close?0:top?-.145:-.202,close?-.067:.026,close?.191:.208);
    const offset=close?[.06,-.104,.043]:top?[0,-.02,1.72]:[-.375,-1.365,.952];
    camera.position.set(...offset).multiplyScalar(Math.max(1,1.57/camera.aspect)).add(orbit.target);
    camera.lookAt(orbit.target);orbit.update();render();
  }
  orbit.addEventListener('change',render);
  function update(q,height,contact,dist,view){
    upper.rotation.z=q[0];lower.rotation.z=q[1];wrist.rotation.z=q[2];carriage.position.z=q[3];
    geoms.string.position.z=stringZ+height;
    marker.visible=!!contact;marker.position.y=dist-.125;
    if(mode!==view){mode=view;cameraPose()}else render();
  }
  const observer=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    cameraPose();
  });
  observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    sun.shadow.dispose();renderer.dispose();
  },{once:true});
  return {update,home:cameraPose};
}
