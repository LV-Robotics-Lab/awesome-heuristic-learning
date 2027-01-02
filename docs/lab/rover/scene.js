import * as THREE from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const tau=2*Math.PI,deg=Math.PI/180;
const V=(...a)=>new THREE.Vector3(...a);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const white=0xfffaf1,ink=0x1b2733,slate=0x404b5b,orange=0xff682b,teal=0x00967b;
const floor=0xead9c0,wood=0xbd7755,oak=0xd68f5b,cream=0xf2eddf;

// Model units are centimetres. +x points right in the map and +z points down.
// Furniture footprints and the 28 cm collision circle match the Go world.
// The vehicle body, cabin, wheels and furniture detailing are illustrative.
export function studio(root,signal){
  const canvas=root.querySelector('.ms-room'),wrap=canvas.parentElement;
  const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true});
  r.setClearColor(0xd2deda);
  r.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene();
  const seen=new Map();
  function group(parent=scene,x=0,y=0,z=0){
    const m=new THREE.Group();m.position.set(x,y,z);parent.add(m);return m;
  }
  function material(hex,lit=true){
    if(hex?.isMaterial)return hex;
    const k=hex+'-'+lit;
    if(!seen.has(k))seen.set(k,lit?new THREE.MeshStandardMaterial({color:hex,roughness:.78}):
      new THREE.MeshBasicMaterial({color:hex,side:THREE.DoubleSide}));
    return seen.get(k);
  }
  const shapeCache=new Map();
  function mesh(parent,key,make,c,x,y,z){
    if(!shapeCache.has(key))shapeCache.set(key,make());
    const m=new THREE.Mesh(shapeCache.get(key),material(c));parent.add(m);m.position.set(x,y,z);
    return m;
  }
  function box(p,c,x,y,z,w,h,d,radius=0){
    const k=[w,h,d,radius].join('/');
    if(!radius)return mesh(p,k,()=>new THREE.BoxGeometry(w,h,d),c,x,y,z);
    return mesh(p,k,()=>{
      const g=new THREE.BoxGeometry(w,h,d,7,7,7);
      const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
      const v=V(),a=V();
      const size=[w,h,d].map(d=>d/2-Math.min(radius,w/2,h/2,d/2));
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i);
        a.set(...v.toArray().map((c,j)=>clamp(c,-size[j],size[j])));
        v.sub(a).normalize();
        normal.setXYZ(i,v.x,v.y,v.z);
        v.multiplyScalar(Math.min(radius,w/2,h/2,d/2)).add(a);
        pos.setXYZ(i,v.x,v.y,v.z);
      }
      return g;
    },c,x,y,z);
  }
  function cylinder(p,c,x,y,z,w,h,n=28){
    return mesh(p,'c'+[w,h,n],()=>new THREE.CylinderGeometry(w,w,h,n),c,x,y,z);
  }
  function ball(p,c,x,y,z,s){
    return mesh(p,'b'+s,()=>new THREE.SphereGeometry(s,24,20),c,x,y,z);
  }
  function ring(p,c,x,y,z,s,width){
    const m=mesh(p,'r'+[s,width],()=>new THREE.RingGeometry(s-width,s,80),material(c,false),x,y,z);
    m.rotation.x=-tau/4;return m;
  }
  const stamp=document.createElement('canvas');stamp.width=stamp.height=128;
  const b=stamp.getContext('2d'),g=b.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,.57],[.55,.36],[.85,.12],[1,0]])g.addColorStop(r,'rgba(47,29,17,'+a+')');
  b.fillStyle=g;b.fillRect(0,0,128,128);
  const shadowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(stamp),transparent:true,depthWrite:false});
  function shadow(p,x,y,z,w,d){
    const v=mesh(p,'shadow',()=>new THREE.PlaneGeometry(1,1),shadowMat,x,y,z);
    v.rotation.x=-tau/4;v.scale.set(w,d,1);return v;
  }
  const room=group();
  box(room,0xa0b4ae,158.5,-7,175,325,13,358,4);
  box(room,floor,158.5,-1.3,175,317,2.6,350);
  for(let i=0;i<14;i++){
    box(room,i%4===0?0xe8d4b5:i%3===0?0xe6d1b3:0xecdabf,158.5,.04,12.5+i*25,317,.08,24.55);
    const n=[46,113,72,156,23][i%5];
    for(let j=n;j<317;j+=153)box(room,0xd5c1a1,j,.09,12.5+i*25,.38,.04,24.7);
  }
  for(const [x,z,w,d] of [[158.5,-2,325,4],[158.5,352,325,4],[319,175,4,350],[-2,57.5,4,115],[-2,292.5,4,115]]){
    box(room,0xf6f6ed,x,7,z,w,14,d);
    box(room,0xdce6df,x,14.5,z,w,.99,d);
  }
  box(room,0x57665e,-2,3,175,4,6,120);
  for(const z of [116,234])box(room,0x57665e,-2,16,z,7,32,8,1);
  // Four rectangles from Furniture in policy.go. Keep legs and tabletop items
  // inside the simulation footprint and show the round table's square keep-out.
  const sofa=group(room);
  shadow(sofa,78,.18,53,230,171);
  box(sofa,0x357979,73,17,52,146,24,104,6);
  box(sofa,0x468f8a,73,39,13,144,60,25,7);
  for(const x of [8,138])box(sofa,0x4b908c,x,32,60,16,42,86,5);
  for(const x of [45,101]){
    box(sofa,0x66b3a8,x,32,65,55.5,15,76,5);
    box(sofa,0x68b0a8,x,53,31,55,38,16,6).rotation.x=-.17;
  }
  const cushion=box(sofa,0xffd7a5,32,52,54,26,25,14,6);
  cushion.rotation.set(-.4,.3,.23);
  function table(x,z,w,d){
    shadow(room,x,.18,z,w*1.43,d*1.62);
    for(const a of [-1,1])for(const b of [-1,1])box(room,wood,x+a*(w/2-6),27,z+b*(d/2-6),6,54,6,1.4);
    box(room,oak,x,56,z,w,7,d,2);
  }
  table(227.5,311,179,78);table(284,247,66,50);
  box(room,slate,202,60.4,307,50,1.7,31,1);
  box(room,0xc1d7ca,201,61.6,311,39,1.2,16,1);
  const screen=box(room,ink,202,74,293,50,30,2,1);
  screen.rotation.x=-.18;
  box(room,0x517d84,202,75,294.4,47,25,1).rotation.x=-.18;
  for(let i=0;i<3;i++)box(room,[0xcb7355,cream,0x527b91][i],275,61.5+i*3,251,24,3,28,1).rotation.y=.075*i;
  cylinder(room,white,243,65,310,5,11);cylinder(room,wood,243,70.7,310,4,.6);
  box(room,0xc2a289,278,.15,41.5,78,.12,83);
  shadow(room,279,.24,41,125,127);
  cylinder(room,wood,278,19,41.5,16,38);
  cylinder(room,0xd9a06b,278,41,41.5,39,6);
  cylinder(room,white,278,51,41.5,10,14);
  for(let i=0;i<7;i++){
    const d=i*tau/7;
    const m=ball(room,i%2===0?0x448870:0x75a674,278+8*Math.sin(d),64,41.5+8*Math.cos(d),7);
    m.scale.set(.55,1.8,.85);m.rotation.set(.48*Math.cos(d),0,-.48*Math.sin(d));
  }
  // Draw the simulated vehicle as an offset camera mast on a compact chassis.
  const robot=group(),tyres=[];
  shadow(robot,1,.46,1,69,62);
  const footprint=ring(robot,0xa64b2b,0,.48,0,28,.75);
  box(robot,ink,0,10,0,43,10,29,3);
  box(robot,white,0,16,0,42,8,30,3);
  box(robot,orange,-4,21,0,32,6.4,28,2.4);
  for(const sign of [-1,1]){
    for(const dx of [-13,13]){
      const axle=group(robot,dx,8,17*sign);
      const tire=cylinder(axle,ink,0,0,0,8,6);
      tire.rotation.x=tau/4;
      cylinder(axle,slate,0,0,sign*3.1,5,1).rotation.x=tau/4;
      cylinder(axle,white,0,0,sign*3.9,2.4,1).rotation.x=tau/4;
      tyres.push([axle,dx]);
    }
    box(robot,material(0xfff1a6,false),21,17,9*sign,2.2,4,8,1);
    box(robot,material(0xd7412c,false),-21,17,9*sign,2.2,3,6,1);
    box(robot,slate,-1,35,sign*4,2,24,2,.5);
  }
  for(let i=0;i<4;i++)box(robot,ink,-15+i*2.7,24.4,0,1,.5,13);
  cylinder(robot,ink,0,26,0,8,4);
  box(robot,white,0,50,0,11,10,22,2.4);
  box(robot,ink,4,50,0,5,9,21,2);
  cylinder(robot,0x536072,7,50,0,4,3).rotation.z=tau/4;
  cylinder(robot,material(0x1e5770,false),9,50,0,3,1).rotation.z=tau/4;
  ball(robot,material(0x9ef8c7,false),6.3,50,-7,1.15);
  const aim=group();ring(aim,teal,0,.52,0,10,2.2);ring(aim,0xf4ffdd,0,.51,0,12,1.2);
  const pin=group(aim);
  for(const i of [-1,1])box(pin,material(teal,false),0,10,0,1.8,14,1.8).rotation.x=.65*i;
  ball(pin,material(teal,false),0,19,0,4);
  const human=group();
  shadow(human,0,.24,0,48,40);ring(human,0x82507b,0,.5,0,15,1);
  for(const s of [1,-1]){
    cylinder(human,ink,0,16,s*6,4,32);
    box(human,white,2,4,s*6,14,6,9,2);
  }
  box(human,0x99517b,0,44,0,20,32,26,9);
  ball(human,0xe6ad87,0,66,0,11);
  ball(human,ink,-1,71,0,10.5).scale.set(1, .72,1);
  const estimates=group(),ghost=group(estimates);
  ring(ghost,0x087daa,0,.8,0,25,1.2);
  for(const s of [-1,1])box(ghost,material(0x087daa,false),26,1,4*s,12,1,1.8).rotation.y=.62*s;
  const cloud=new THREE.InstancedMesh(new THREE.SphereGeometry(1.85,8,6),material(0x087daa,false),36);
  cloud.frustumCulled=false;estimates.add(cloud);
  function poly(shade,max=3000){
    const p=new THREE.BufferGeometry();
    const attr=new THREE.BufferAttribute(new Float32Array(max*3),3);
    p.setAttribute('position',attr);
    const line=new THREE.Line(p,new THREE.LineBasicMaterial({color:shade}));
    line.frustumCulled=false;scene.add(line);
    return (points,n=points?.length||0)=>{
      for(let i=0;i<Math.min(max,n);i++)attr.setXYZ(i,points[i][0],.72,points[i][1]);
      attr.needsUpdate=true;p.setDrawRange(0,Math.min(max,n));line.visible=n>1;
    };
  }
  const trail=poly(0xac5021),guide=poly(0x028675),fan=poly(0xd56132,6);
  const sun=new THREE.DirectionalLight(0xfff6e3,2.14);sun.position.set(-260,540,180);scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xf6fbff,0xc7d3e0,1.86));
  const camera=new THREE.OrthographicCamera(-260,260,210,-210,1,2250);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minPolarAngle=.03;orbit.maxPolarAngle=1.43;
  orbit.minZoom=.72;orbit.maxZoom=4.1;
  const center=V(158.5,16,175);
  const place=V();
  let width=1,height=1,mode='room',state,setting=false,angle=0;
  const put=()=>{
    if(!state||signal.aborted)return;
    pin.rotation.y=-Math.atan2(camera.position.z-orbit.target.z,camera.position.x-orbit.target.x);
    r.render(scene,camera);
    const q=state,mark=(el,obj,tall)=>{
      place.copy(obj.position);place.y=tall;place.project(camera);
      const x=(.5+place.x*.5)*width,y=(.5-place.y*.5)*height;
      el.hidden=x<10||x>width-10||y<4||y>height-4;
      el.style.left=clamp(x,36,width-36)+'px';el.style.top=clamp(y,24,height-19)+'px';
    };
    mark(q.label,aim,31);
  };
  function setup(reset){
    const flat=mode==='plan',chase=mode==='follow';
    let s=flat?376:chase?224:435;
    s=Math.max(s,(chase?229:flat?353:512)*height/width);
    camera.left=-(camera.right=s/2*width/height);
    camera.bottom=-(camera.top=s/2);
    if(reset){
      orbit.target.copy(chase?robot.position:center);
      if(chase)orbit.target.y=14;
      camera.position.copy(orbit.target).add(flat?V(0,820,1):chase?V(-400*Math.cos(angle),420,-400*Math.sin(angle)):V(-269,775,302));
      camera.zoom=1;
    }
    camera.updateProjectionMatrix();setting=true;orbit.update();setting=false;put();
  }
  orbit.addEventListener('change',()=>{if(!setting)put()});
  const ro=new ResizeObserver(()=>{
    if(!wrap.clientWidth||!wrap.clientHeight)return;
    width=wrap.clientWidth;height=wrap.clientHeight;
    r.setSize(width,height,false);setup(false);
  });
  ro.observe(wrap);
  const stampMat=new THREE.Matrix4();
  const point=V();
  function paint(q){
    state=q;
    const {x,y,phi,goal,frame,leg,walked,est,points,trailPath,lens}=q;
    const old=robot.position.clone();
    robot.position.set(x,0,y);robot.rotation.y=-phi;angle=phi;
    for(const [axle,dx] of tyres)axle.rotation.y=dx>0?(frame.steer_pwm-150)*.009:0;
    footprint.material=material(q.hit?0xee251e:0xa64b2b,false);
    human.visible=frame.person_active;
    if(human.visible)human.position.set(frame.person_x,0,frame.person_y);
    aim.position.set(goal.X,0,goal.Y);
    estimates.visible=lens;
    ghost.visible=!!est;
    if(est){ghost.position.set(est[1],0,est[2]);ghost.rotation.y=-est[3]}
    cloud.count=points?.length||0;
    for(let i=0;i<cloud.count;i++){
      const [x,y,w]=points[i],r=clamp(Math.sqrt(w)*20,.5,2.3);
      stampMat.makeScale(r,r,r);stampMat.setPosition(x,2.9,y);cloud.setMatrixAt(i,stampMat);
    }
    cloud.instanceMatrix.needsUpdate=true;
    guide(trailPath);trail(leg.Traj,walked+1);
    const meshRay=deg*(q.column-30)*64/60;
    const pointOnRay=a=>[frame.x+q.range(a)*Math.cos(a),frame.y+q.range(a)*Math.sin(a)];
    const dir=frame.phi_deg*deg;
    fan(q.fan?[pointOnRay(dir-32*deg),[frame.x,frame.y],pointOnRay(dir+meshRay),[frame.x,frame.y],pointOnRay(dir+32*deg)]:null);
    if(mode==='follow'){
      point.subVectors(robot.position,old);orbit.target.add(point);camera.position.add(point);
      setting=true;orbit.update();setting=false;
    }
    put();
  }
  function cameraMode(name){mode=name;setup(true)}
  setup(true);
  signal.addEventListener('abort',()=>{
    ro.disconnect();orbit.dispose();
    const mats=new Set(seen.values());
    scene.traverse(x=>{
      x.geometry?.dispose();
      if(x.material)mats.add(x.material);
      if(x.isInstancedMesh)x.dispose();
    });
    for(const x of mats){x.map?.dispose();x.dispose()}
    r.dispose();r.forceContextLoss();
  },{once:true});
  return {paint,cameraMode};
}
