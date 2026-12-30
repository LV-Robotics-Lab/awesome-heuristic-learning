// All geometry is in table coordinates. The blade face uses the policy's
// own normal and final link direction, including the sixth hinge's roll.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {frame,sub,add,mul} from './motion.js';

const V=p=>new T.Vector3(...p),up=new T.Vector3(0,0,1),zero=[0,0,0];
const lines=(n,color,opacity=1)=>{
  const g=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(3*n),3);
  g.setAttribute('position',p);g.setDrawRange(0,0);
  const shape=new T.Line(g,new T.LineBasicMaterial({color,transparent:true,opacity}));
  shape.frustumCulled=false;
  shape.path=values=>{
    const count=Math.min(n,values.length);
    for(let i=0;i<count;i++)p.setXYZ(i,...values[i]);
    p.needsUpdate=true;g.setDrawRange(0,count);
  };
  return shape;
};
export function court(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),eye=new T.OrthographicCamera(-3,3,1.8,-1.8,.02,80);
  scene.background=new T.Color(0x171b1b);
  scene.fog=new T.FogExp2(0x171b1b,.043);
  eye.up.copy(up);
  const controls=new OrbitControls(eye,canvas);
  controls.maxPolarAngle=Math.PI*.49;
  controls.enablePan=true;
  controls.minZoom=.7;controls.maxZoom=6;
  const steel=new T.MeshStandardMaterial({color:0x9aaeb7,roughness:.34,metalness:.46});
  const steelDark=new T.MeshStandardMaterial({color:0x36424a,roughness:.47,metalness:.5});
  const ink=new T.MeshStandardMaterial({color:0x172127,roughness:.6});
  const enamel=new T.MeshStandardMaterial({color:0xedefe9,roughness:.32,metalness:.05});
  const orange=new T.MeshStandardMaterial({color:0xf15927,roughness:.37});
  const wood=new T.MeshStandardMaterial({color:0xe6ae64,roughness:.58});
  const rubber=new T.MeshStandardMaterial({color:0xe03b26,roughness:.58});
  const white=new T.MeshBasicMaterial({color:0xf4f5ed});
  const aqua=new T.MeshBasicMaterial({color:0x6ee0cb});
  const brass=new T.MeshBasicMaterial({color:0xffb371});
  const ghost=new T.MeshBasicMaterial({color:0xffbe75,transparent:true,opacity:.30,depthWrite:false});
  const steelBlue=new T.MeshStandardMaterial({color:0x006789,roughness:.81});
  const hemisphere=new T.HemisphereLight(0xfff9ef,0x91b4bc,1.72);
  hemisphere.position.set(0,0,5);
  const key=new T.DirectionalLight(0xfff9ec,2.31);
  key.position.set(-4.8,-3.5,7.3);key.target.position.set(-.65,0,0);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.003;
  Object.assign(key.shadow.camera,{left:-3.5,right:3.5,bottom:-3.5,top:3.5,near:2,far:16});
  const fill=new T.DirectionalLight(0xb3dcff,1.3);fill.position.set(1.6,3,3);
  scene.add(hemisphere,key,key.target,fill);

  const boxGeo=new T.BoxGeometry(),cylGeo=new T.CylinderGeometry(1,1,1,36).rotateX(Math.PI/2);
  const ballGeo=new T.SphereGeometry(1,32,18);
  function place(group,geo,mat,scale,p,shade=true){
    const m=new T.Mesh(geo,mat);
    m.position.set(...p);m.scale.set(...scale);group.add(m);
    m.castShadow=shade;m.receiveShadow=shade;
    return m;
  }
  const box=(p,d,mat,parent=scene,shade=true)=>place(parent,boxGeo,mat,d,p,shade);
  const cyl=(p,r,h,mat,parent=scene,shade=true)=>place(parent,cylGeo,mat,[r,r,h],p,shade);
  const sphere=(p,r,mat,parent=scene,shade=true)=>place(parent,ballGeo,mat,[r,r,r],p,shade);
  function group(parent=scene){const g=new T.Group();parent.add(g);return g}
  function orient(m,z){m.quaternion.setFromUnitVectors(up,V(z).normalize())}
  function link(m,a,b){
    m.scale.z=V(b).distanceTo(V(a));
    m.position.set(...mul(add(a,b),.5));
    orient(m,sub(b,a));
  }
  const floor=new T.MeshStandardMaterial({color:0x27322f,roughness:1});
  box([-.5,0,-.787],[35,35,.05],floor,scene,false).receiveShadow=true;
  const grid=new T.GridHelper(18,36,0x475651,0x475651);
  grid.rotation.x=Math.PI/2;grid.position.z=-.76;grid.material.transparent=true;grid.material.opacity=.26;
  scene.add(grid);

  // 2.74 m × 1.525 m table, 15.25 cm net. White lines are above the surface.
  box([0,0,-.022],[2.74,1.525,.044],steelBlue);
  box([0,0,-.068],[2.7,1.48,.054],ink);
  for(const sign of [-1,1]){
    box([0,.7525*sign,.0007],[2.74,.02,.001],enamel,scene,false);
    box([1.36*sign,0,.0007],[.02,1.505,.001],enamel,scene,false);
    box([0,.89*sign,.04],[.029,.025,.24],ink);
    box([0,.82*sign,-.055],[.07,.18,.038],steelDark);
    box([0,.89*sign,.15],[.033,.031,.012],enamel);
    for(const y of [-.59,.59]){
      box([sign*1.06,y,-.414],[.064,.064,.66],steelDark);
      box([sign*1.06,y,-.735],[.098,.10,.05],ink);
      box([sign*.86,y,-.21],[.049,.046,.61],steelDark).rotation.y=sign*-.93;
    }
    box([sign*1.06,0,-.53],[.04,1.18,.053],steelDark);
  }
  box([0,0,.0006],[2.73,.006,.001],enamel,scene,false);
  box([0,0,.149],[.008,1.8,.007],white,scene,false);
  const meshNet=new T.MeshBasicMaterial({color:0x102025,transparent:true,opacity:.46,depthWrite:false});
  box([0,0,.075],[.003,1.76,.145],meshNet,scene,false);
  const knots=[];
  for(let i=-40;i<=40;i++)knots.push(-.002,i*.022,0,-.002,i*.022,.15);
  for(let i=0;i<7;i++)knots.push(-.002,-.88,.022*i,-.002,.88,.022*i);
  const web=new T.BufferGeometry();
  web.setAttribute('position',new T.Float32BufferAttribute(knots,3));
  scene.add(new T.LineSegments(web,new T.LineBasicMaterial({color:0xf2f6f5,opacity:.34,transparent:true})));

  // Long travel rails and transverse cross slide. The pedestal follows
  // both axes, while the carriage follows only the first one.
  box([-2.65,0,-.72],[2.44,2.02,.08],ink);
  const longitudinal=group(),lateral=group(longitudinal);
  box([0,0,-.58],[.35,1.89,.09],steelDark,longitudinal);
  box([0,0,-.478],[.31,.27,.08],orange,lateral);
  for(const d of [-1,1]){
    box([-2.65,.84*d,-.655],[2.32,.082,.05],steel);
    box([-2.65,.84*d,-.628],[2.26,.036,.009],steelDark);
    box([0,.84*d,-.611],[.31,.14,.05],orange,longitudinal);
    box([.09*d,0,-.528],[.024,1.85,.018],steel,longitudinal);
    for(let j=0;j<17;j++)box([-3.62+.12*j,.942*d,-.679],[.008,.041,.006],steel,scene,false);
  }
  cyl([0,0,-.193],.087,.508,enamel,lateral);
  for(const z of [-.404,.024])cyl([0,0,z],.101,.066,steelDark,lateral);
  box([.325,0,.094],[.778,.14,.084],enamel,lateral);
  box([.325,0,.060],[.778,.145,.021],steelDark,lateral);
  cyl([.65,0,.162],.069,.07,steel,lateral);
  cyl([.65,0,.198],.072,.022,orange,lateral);
  const joints=[.067,.054,.042].map(r=>{
    const node=group();
    cyl(zero,r,2*r,steelDark,node);
    for(const d of [-1,1]){
      cyl([0,0,d*r],r*.87,.008,enamel,node);
      cyl([0,0,d*(r+.006)],r*.63,.007,orange,node);
      cyl([0,0,d*(r+.011)],r*.20,.009,steelDark,node);
    }
    return node;
  });
  const links=[.043,.033,.028].map((r,i)=>cyl(zero,r,1,i===2?steel:enamel));
  function paddle(preview){
    const node=group();
    if(!preview){
      cyl([-.134,0,0],.015,.13,ink,node).rotation.y=Math.PI/2;
      cyl([-.172,0,0],.019,.015,orange,node).rotation.y=Math.PI/2;
      box([-.077,0,0],[.039,.032,.01],wood,node);
    }
    cyl(zero,.08,.008,preview?ghost:wood,node,!preview);
    if(!preview){
      cyl([0,0,.005],.079,.002,rubber,node);
      cyl([0,0,-.005],.079,.002,ink,node);
    }
    place(node,new T.TorusGeometry(.080,.0017,6,50),preview?brass:wood,[1,1,1],zero,false);
    return node;
  }
  const bat=paddle(false),predicted=paddle(true);
  function pose(obj,b){
    const n=V(b.n).normalize(),forward=V(b.along).normalize();
    obj.position.set(...b.p);
    obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(forward,n.clone().cross(forward),n));
  }
  const flight=lines(2500,0x81f1de,.98),forecast=lines(11,0xffc569,.96);
  const bead=sphere(zero,.02,new T.MeshStandardMaterial({color:0xfffbeb,emissive:0x998878}),scene,false);
  const marker=group(bead);
  place(marker,new T.RingGeometry(1.5,1.9,32),
    new T.MeshBasicMaterial({color:0x91f4d8,side:T.DoubleSide,depthTest:false}),[1,1,1],zero,false).renderOrder=8;
  const shadowMat=new T.MeshBasicMaterial({color:0x142928,opacity:.42,transparent:true});
  const shadow=cyl(zero,.032,.003,shadowMat,scene,false);
  const estimated=group();
  place(estimated,new T.RingGeometry(.052,.064,40),brass,[1,1,1],zero,false);
  const missLine=lines(2,0xffbd73,.95);
  scene.add(missLine);
  const moving=group();
  place(moving,new T.RingGeometry(.032,.046,40),aqua,[1,1,1],zero,false);
  const impact=sphere(zero,.017,brass,scene,false);
  const aim=group();
  place(aim,new T.RingGeometry(.025,.034,40),brass,[1,1,1],zero,false);
  scene.add(flight,forecast);
  let view='side',disposed=false;
  function draw(){
    if(disposed)return;
    marker.quaternion.copy(eye.quaternion);aim.quaternion.copy(eye.quaternion);
    const focus=canvas.clientHeight*eye.zoom/(eye.top-eye.bottom);
    marker.scale.setScalar(Math.max(.022,6.5/Math.max(1,focus)));
    renderer.render(scene,eye);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||disposed)return;
    const ratio=w/h;
    const vertical=view==='bat'?Math.max(1.48,2.54/ratio):view==='top'?Math.max(3.36,6.8/ratio):Math.max(3.08,6.05/ratio);
    const horizontal=ratio*vertical;
    Object.assign(eye,{left:-horizontal/2,right:horizontal/2,top:vertical/2,bottom:-vertical/2});
    eye.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  }
  function camera(mode='side'){
    view=mode;eye.zoom=1;
    if(mode==='top'){
      eye.position.set(-.91,-.03,6.6);
      controls.target.set(-.91,0,0);
    }else if(mode==='bat'){
      eye.position.set(-.4,-3.4,1.55);
      controls.target.set(-1.91,0,-.014);
    }else{
      eye.position.set(-3.18,-6.32,3.25);
      controls.target.set(-.98,0,-.045);
    }
    controls.update();resize();
  }
  function paint(s){
    if(disposed)return;
    const {q,bat:b,p}=s;
    longitudinal.position.x=-2.65+q[0];lateral.position.y=q[1];
    for(let j=0;j<3;j++){
      joints[j].position.set(...b.path[j]);orient(joints[j],b.hinge);
      link(links[j],b.path[j],j===2?add(b.path[2],mul(b.along,.065)):b.path[j+1]);
    }
    pose(bat,b);
    bead.position.set(...p);
    const on=Math.abs(p[0])<=1.37&&Math.abs(p[1])<=.7625;
    shadow.position.set(p[0],p[1],on?.003:-.752);
    shadow.visible=p[2]>shadow.position.z;
    flight.path(s.path);
    const find=['estimate','meet','pulse','iteration','solve','limit','test','commit','bounce'].includes(s.op);
    const preview=find&&s.ghost;
    predicted.visible=forecast.visible=!!preview;
    if(preview){pose(predicted,frame(preview.q));forecast.path(preview.arc)}
    aim.visible=!!(find&&s.target);
    if(aim.visible)aim.position.set(...s.target);
    impact.visible=!!s.contact;
    if(impact.visible)impact.position.set(...s.contact);
    const last=s.landing||(s.seen===2?s.shot.bounce[0]:zero);
    estimated.visible=!!s.predictedBounce&&(find||s.op==='approach');
    missLine.visible=estimated.visible&&s.seen===2;
    if(estimated.visible){
      const [x,y]=s.predictedBounce;
      estimated.position.set(x,y,.004);
      if(missLine.visible)missLine.path([[x,y,.005],[last[0],last[1],.005]]);
    }
    moving.visible=s.seen===2;
    moving.position.set(last[0],last[1],.003);
    draw();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener('change',draw);
  camera();
  return {paint,camera,destroy(){
    disposed=true;observer.disconnect();controls.dispose();
    const resources=new Set();
    scene.traverse(x=>{if(x.geometry)resources.add(x.geometry);if(x.material)resources.add(x.material)});
    for(const x of resources)x.dispose();
    key.shadow.dispose();renderer.dispose();
  }};
}
