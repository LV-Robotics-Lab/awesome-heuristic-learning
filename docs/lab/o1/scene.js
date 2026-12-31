import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const warm=0xf87836,teal=0x058c84;
function material(color,opts={}){
  return new T.MeshStandardMaterial({color,roughness:.55,metalness:.17,...opts});
}
function release(group){
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  group.clear();
}
function model(buffer,robot){
  const root=new T.Group(),bytes=new DataView(buffer);
  let cursor=0;
  for(const name of robot.body_names.slice(1)){
    const vertices=bytes.getUint32(cursor,true),indices=bytes.getUint32(cursor+4,true);
    cursor+=8;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,cursor,vertices*3),3));
    cursor+=12*vertices;
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer,cursor,indices),1));
    cursor=(cursor+indices*2+3)&~3;
    geometry.computeVertexNormals();
    let tint=0xf3f6f3;
    if(/roll|hip_pitch|waist|wrist|elbow|ankle_pitch/.test(name))tint=0x273b45;
    if(/pelvis|shoulder_yaw/.test(name))tint=0x166967;
    if(/ankle_roll/.test(name))tint=name.startsWith('right')?warm:teal;
    const part=new T.Mesh(geometry,material(tint));
    part.name=name;
    part.castShadow=part.receiveShadow=true;
    root.add(part);
  }
  if(cursor!==bytes.byteLength)throw Error('Mesh table size');
  return root;
}

// Draw the exact surface boxes, including pitch. Edge marks are visual aids only.
function surface(boxes,id,base,guards){
  release(base);release(guards);
  const stairs=/^(up|down)/.test(id),gap=id.startsWith('gap'),ledge=id.startsWith('box');
  for(const [i,[x,y,z,hx,hy,hz,c,s]] of boxes.entries()){
    const group=new T.Group(),rail=stairs&&i>=12;
    group.position.set(x,y,z);group.rotation.y=Math.atan2(s,c);
    const color=rail?0x498eb0:gap&&i===1?0x23394a:ledge&&i===1?0x78b2ae:
      stairs?(i%2?0x95aeb4:0xaac2c7):(i%2?0x9cb2b6:0xb8cbcd);
    const slab=new T.Mesh(new T.BoxGeometry(2*hx,2*hy,2*hz),
      material(color,{roughness:.9,metalness:.02,transparent:rail,opacity:rail?(hy>.025?.115:.34):1,depthWrite:!rail}));
    slab.receiveShadow=!rail;
    group.add(slab);
    if(rail){
      const wire=new T.LineSegments(new T.EdgesGeometry(slab.geometry),
        new T.LineBasicMaterial({color:0x3d738b,transparent:true,opacity:.48}));
      group.add(wire);guards.add(group);
      continue;
    }
    function stripe(offset,width,tint,span=2*hy){
      const mark=new T.Mesh(new T.PlaneGeometry(width,span),material(tint,{metalness:0,roughness:1}));
      mark.position.set(offset,0,hz+.0008);
      mark.receiveShadow=true;group.add(mark);
    }
    if(stairs&&i>0&&i<11)stripe((id.startsWith('up')?-1:1)*(hx-.017),.024,0x345565);
    if((gap||ledge)&&i!==1)stripe((i? -1:1)*(hx-.021),.041,warm);
    if(hx>1&&(i!==1||!gap)){
      for(let k=Math.ceil(x-hx);k<x+hx;k++){
        if(Math.abs(k-x)<hx-.06)stripe(k-x,.007,0x8ca6ac);
      }
    }
    base.add(group);
  }
}
export function createScene(canvas,visuals,robot,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const world=new T.Scene(),base=new T.Group(),guards=new T.Group(),parts=model(visuals,robot);
  world.background=new T.Color(0xe3ecee);
  world.fog=new T.Fog(0xe3ecee,7,23);
  world.add(base,guards,parts,new T.HemisphereLight(0xf7ffff,0xa2b3be,1.78));
  const key=new T.DirectionalLight(0xfff3da,2.13);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.25,far:18});
  key.shadow.bias=-.0003;key.shadow.normalBias=.0028;
  const rim=new T.DirectionalLight(0xcbf0ff,1.17);rim.position.set(-2.3,2.1,3);
  world.add(key,key.target,rim);
  const camera=new T.PerspectiveCamera(34,1,.035,65);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=1.45;orbit.maxDistance=15;orbit.maxPolarAngle=1.565;
  const marker=new T.Mesh(new T.RingGeometry(.045,.056,28),new T.MeshBasicMaterial(
    {color:0xff773b,transparent:true,opacity:.97,depthTest:false,depthWrite:false,side:T.DoubleSide}));
  marker.visible=false;marker.renderOrder=50;world.add(marker);
  const center=new T.Vector3(),delta=new T.Vector3();
  let body=null,mode='track',changed=false,selected=-1,queued=0,disposed=false;
  function render(){
    if(disposed||queued)return;
    queued=requestAnimationFrame(()=>{
      queued=0;
      if(!body||disposed)return;
      marker.quaternion.copy(camera.quaternion);
      renderer.render(world,camera);
    });
  }
  function link(){
    marker.visible=Boolean(body&&selected>=0);
    if(marker.visible){
      const joint=robot.joints[selected],name=joint.name.replace('_joint','_link');
      const id=robot.body_names.indexOf(name==='waist_pitch_link'?'torso_link':name);
      if(id<1){marker.visible=false;return}
      marker.position.fromArray(body.position,3*id);
    }
  }
  function target(reset=false){
    if(!body)return;
    const small=camera.aspect<1.24;
    const offset=mode==='rear'?.08:small?.17:.44;
    center.set(body.q[0]+offset,body.q[1],body.q[2]+.015);
    if(reset){
      delta.set(...(mode==='side'?[0,-3.28,.52]:mode==='rear'?[-3.26,-1.32,1.36]:[1.47,-2.96,1.01]));
      if(small)delta.multiplyScalar(1.06);
      changed=false;
    }else delta.copy(camera.position).sub(orbit.target);
    orbit.target.copy(center);
    camera.position.copy(center).add(delta);
    orbit.update();
    key.target.position.copy(center);
    key.position.copy(center).add(new T.Vector3(-1.8,-3.4,5.72));
  }
  function resize(){
    const {clientHeight:h,clientWidth:w}=canvas.parentElement;
    if(!h||!w||disposed)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();target(!changed);render();
  }
  const watch=new ResizeObserver(resize);watch.observe(canvas.parentElement);resize();
  orbit.addEventListener('change',render);
  orbit.addEventListener('start',()=>{changed=true});
  signal.addEventListener('abort',()=>{
    disposed=true;watch.disconnect();cancelAnimationFrame(queued);orbit.dispose();
    release(world);renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {
    show(boxes,course){surface(boxes,course,base,guards);render()},
    pose(next,reset=false){
      if(next===body&&!reset)return;
      body=next;
      for(let i=0;i<parts.children.length;i++){
        const mesh=parts.children[i],k=(i+1)*4;
        mesh.position.fromArray(body.position,(i+1)*3);
        const q=body.rotation;
        mesh.quaternion.set(q[k+1],q[k+2],q[k+3],q[k]);
      }
      link();target(reset);render();
    },
    joint(index){selected=index;link();render()},
    view(value){mode=value;target(true);render()},
    rails(on){guards.visible=on;render()}
  };
}
