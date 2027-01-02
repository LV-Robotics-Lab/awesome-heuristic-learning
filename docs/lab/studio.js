import {tables} from './tables.js?v=latexFly';
import {dexObjects} from './code2control/paint.js';
import {sawyerStage} from './hl15mw/stage.js';
import {adroitStage} from './adroit/studio.js';
import {paintColor} from './jepa3d/stage.js';
import {hlStage} from './hl3550/studio.js';
import {transportStage} from './transport/studio.js';
import {neroStage} from './nero/studio.js?v=panda1';
import {podsStage} from './pods499/studio.js';
import {shadowStage} from './fetch/golf/hand.js';
import {pandaStage} from './rs-golf/studio.js';
import {mwGolfStage} from './mw-golf/studio.js';
import {fetchStage} from './fetch/studio.js';
import {handTargets} from './dex-keypoints/markers.js';
import {letterTargets} from './kori/targets.js';
import {contactStage} from './code2jepa/stage.js';
import {copulaStage} from './copula/stage.js?v=pz3';
import {paintCyber,cyberLighting,cyberTouch} from './cyberdex/paint.js';
import {paintPair,illuminate as orbitLighting} from './baoding/paint.js';
import {paintWuji,wujiLighting} from './wuji/paint.js';
import * as T from './vendor/three.module.min.js';
import {paintLink,poolSurface,axles} from './envpool/stage.js?v=gym11';
import {lane} from './dyno/lane.js';
import {floor as walkFloor} from './g1walk/floor.js';
import {OrbitControls} from './vendor/OrbitControls.js';
const vec=(a)=>new T.Vector3(...a);
const PI=Math.PI;
const silver=0xdbdfe1,graphite=0x464c54,vermilion=0xff4b19;
function pattern(){
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const g=canvas.getContext('2d');
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){
    g.fillStyle=(i+j)%2?'#ff5516':'#fff5dc';g.fillRect(i*64,j*64,64,64);
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
function modelMesh({v,f}){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(v,3));
  g.setIndex(new T.BufferAttribute(f,1));
  g.computeVertexNormals();
  return g;
}
const finish=(color,metalness=.18,roughness=.5)=>new T.MeshStandardMaterial({color,metalness,roughness});
function shapeOf(o,meshes,id,scene){
  const [r,h,d]=o.size;
  let geo,mat;
  switch(o.type){
    case 7:{
      geo=meshes[o.mesh];
      const pad=/rubber|touch|sensor|tip_skin/i.test(o.body);
      const dark=pad||o.color[0]+o.color[1]+o.color[2]<.88;
      const color=id==='pen'?(dark?graphite:0xadb6bc):(dark?0x424d62:silver);
      mat=finish(color,pad?.02:.28,pad?.77:.42);break;
    }
    case 2:
      geo=new T.SphereGeometry(r,64,40).rotateX(PI/2);
      mat=id==='ball'?new T.MeshStandardMaterial({map:pattern(),roughness:.34}):finish(vermilion);break;
    case 3:
      geo=new T.CapsuleGeometry(r,2*h,10,24).rotateX(PI/2);
      mat=finish(id==='ant'?(o.i%2?0xf75b22:0xe2e0da):[0xd2d4d6,0xd2d4d6,0xff6226][o.i%3]);break;
    case 4:
      geo=new T.SphereGeometry(1,64,40).rotateX(PI/2).scale(r,h,d);
      mat=finish(silver);break;
    case 5:
      geo=new T.CylinderGeometry(r,r,h*2,48).rotateX(PI/2);
      mat=finish(id==='ball'?0x3261d0:vermilion,.08,.35);break;
    case 6:
      geo=new T.BoxGeometry(2*r,2*h,2*d);mat=finish(silver);break;
    default:return;
  }
  const obj=new T.Mesh(geo,mat);
  if(id==='cyberdex')paintCyber(obj,o);
  if(id==='dex5s-pair')paintPair(obj,o);
  if(id==='code2control'&&o.type===2)mat.color.setRGB(...o.color.slice(0,3),T.SRGBColorSpace);
  if(id==='wuji')paintWuji(obj,o);
  if(tables[id]&&!tables[id].custom){
    mat.color.setRGB(o.color[0],o.color[1],o.color[2],T.SRGBColorSpace);
    mat.metalness=.05;mat.roughness=.68;
    obj.castShadow=!!o.body&&o.body!=='world'&&!o.body.startsWith('goal');obj.receiveShadow=true;
  }
  if(id==='g1walk'||id==='g1-996'||id==='dyno-g1'){
    mat.color.set(o.color[0]<.4?0x262b34:0xe3e8f0);
    mat.roughness=o.color[0]<.4?.48:.34;
    mat.metalness=o.color[0]<.4?.16:.20;
    obj.castShadow=obj.receiveShadow=true;
  }
  if(id==='envpool')paintLink(obj,o,scene);
  if((id==='pen'||(id==='code2control'&&scene!=='c2bulb'))&&o.type===5){
    // Paint bands only. Collision shape and mass come directly from the MJB.
    for(const end of [-1,1])for(const [offset,len,c] of [[.008,.016,end===1?0x28292e:0xfff7e0],[.018,.002,0xffebd1],[.022,.001,0xffebd1]]){
      const ring=new T.Mesh(new T.CylinderGeometry(r*1.005,r*1.005,len+.0001,48).rotateX(PI/2),finish(c));
      ring.position.z=end*(h-offset);obj.add(ring);
    }
  }
  obj.matrixAutoUpdate=false;
  return obj;
}
// Only the spectator sees the target outline. The policy renderer has its
// own scene and receives only the original camera observations.
function motionTargets(scene,order){
  const overlay=new T.Group();
  scene.add(overlay);
  const goals=Array.from('JEPA',letter=>[(order.indexOf(letter)*90-135)/1000,-.075]);
  letterTargets(T,overlay,goals);
  return frame=>{
    overlay.visible=frame.motion.ready;
    overlay.position.x=(frame.motion.truth??0)/1000;
  };
}
export function studio(view,id,initial){
  if(id==='hl15mw')return sawyerStage(view,initial);
  if(id==='hl3550')return hlStage(view,initial);
  if(id==='kori-adroit')return adroitStage(view,initial);
  if(id==='kori-transport')return transportStage(view,initial);
  if(id==='nero'||id==='nerone'||id==='nerogolf')return neroStage(view,initial);
  if(id==='airpods499')return podsStage(view,initial);
  if(id==='golf-robot'&&initial.camera.family==='rs-golf')return pandaStage(view,initial);
  if(id==='golf-robot'&&initial.camera.family==='mw-golf')return mwGolfStage(view,initial);
  if(id==='golf-robot'&&initial.camera.task==='hand')return shadowStage(view,initial);
  if(id==='kori-fetch'||id==='golf-robot')return fetchStage(view,initial);
  if(tables[id]?.dir==='code2jepa')return contactStage(view,initial);
  // Every PiPER workcell supplies its own arm meshes instead of generic shapes.
  if(initial.copula)return copulaStage(view,initial);
  const settings=initial.camera;
  const scene=new T.Scene();
  // World-space arrow. Keep its head visible when the force points toward the camera.
  const arrow=id==='g1-996'?new T.Group():null;
  if(arrow){
    const material=new T.MeshBasicMaterial({color:0xff743e,transparent:true,depthTest:false,depthWrite:false});
    const tip=new T.Mesh(new T.ConeGeometry(.058,.14,18),material);
    const shaft=new T.Mesh(new T.CylinderGeometry(.014,.014,1,12),material);
    tip.position.y=-.07;
    tip.renderOrder=shaft.renderOrder=5;
    arrow.add(tip,shaft);
    scene.add(arrow);
  }
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.PerspectiveCamera(settings.fov||36,1,.002,140);
  camera.up.set(...(settings.up||[0,0,1]));
  camera.position.copy(vec(settings.eye));
  const falling=initial.shapes.find(s=>s.i===settings.falling);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.zoomToCursor=false;
  controls.target.copy(vec(settings.target));
  const distance=camera.position.distanceTo(controls.target);
  controls.minDistance=distance*.4;controls.maxDistance=distance*3.5;
  const cache=Object.fromEntries(Object.entries(initial.meshes).map(([k,v])=>[k,modelMesh(v)]));
  const objects=[];
  for(const s of initial.shapes){
    const obj=shapeOf(s,cache,id,settings.scene);
    if(obj&&id==='jepa3d')paintColor(T,obj,s,settings.tiles);
    if(obj){objects.push([s.i,obj]);scene.add(obj)}
  }
  const targets=id==='motion'?motionTargets(scene,settings.order):
    id==='cyberdex'?cyberTouch(objects,view,()=>renderer.render(scene,camera)):
    id==='dex-keypoints'?handTargets(T,scene,view,()=>renderer.render(scene,camera)):
    id==='code2control'?dexObjects(T,objects,initial.shapes,settings.scene):
    settings.letterGoals?letterTargets(T,scene,settings.letterGoals):null;
  const pivots=['cheetah','walker','hopper'].includes(settings.scene)?axles(scene,settings.scene):null;
  let followFloor=poolSurface(settings.scene,scene,renderer);
  if(id==='ant'||(id==='envpool'&&!['reach','swim','humanoid','stand','cheetah','walker','hopper','pusher'].includes(settings.scene))){
    const grid=new T.GridHelper(120,240,0x737875,0x424948);
    grid.rotation.x=PI/2;grid.position.z=-.002;scene.add(grid);
    // Ant crosses the original 120 m patch during a full episode.
    if(id==='ant')followFloor=([x,y])=>grid.position.set(20*Math.round(x/20),20*Math.round(y/20),-.002);
    scene.fog=new T.FogExp2(0x1a1d1c,.093);
  }
  if(tables[id]&&!tables[id].custom){
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    const key=new T.DirectionalLight(0xfffaee,1.75);
    key.position.set(-.25,-.36,.89);key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-.375,right:.375,top:.375,bottom:-.375,near:.04,far:1.7});
    key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);
    key.shadow.bias=-.00012;key.shadow.normalBias=.00055;scene.add(key);
    scene.add(new T.HemisphereLight(0xeaf4ff,0xb4c6d4,1.32));
    const rim=new T.DirectionalLight(0xe4f1ff,.74);rim.position.set(.3,.4,.3);scene.add(rim);
  }else if(id==='cyberdex'){
    cyberLighting(scene,renderer);
  }else if(id==='dex5s-pair'){
    orbitLighting(scene,renderer);
  }else if(id==='wuji'){
    wujiLighting(scene,renderer);
  }else if(id==='g1walk'||id==='g1-996'||id==='dyno-g1'){
    followFloor=walkFloor(scene,renderer);
    if(id==='dyno-g1')lane(scene,renderer);
  }else{
  scene.add(new T.HemisphereLight(0xf3f4ff,0xababaf,1.45));
  for(const [xyz,col,intensity] of [
    [[.15,-.7,1],0xfff6ed,2.4],[[-1,.5,.33],0xc9e3ff,2.0],[[.6,.8,.23],0xfff8ed,1.2],[[0,0,-1],0xb1c0d6,.55]]){
    const l=new T.DirectionalLight(col,intensity);l.position.copy(vec(xyz));scene.add(l);
  }
  }
  let current=initial,manual=false,scale=1;
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',render);
  function home(){
    manual=false;
    controls.target.copy(vec(settings.target));camera.position.copy(vec(settings.eye));
    pose(current);
  }
  function pose(frame){
    const {rot:R,pos:p,xy}=frame;
    current=frame;
    targets?.(frame);
    if(arrow){
      const {step,start,force,dir,center,applied}=frame.pulse;
      // A faint approach cue precedes the measured 50-step force interval.
      const lag=step-start;
      arrow.visible=!!force&&lag>=-350&&lag<=180;
      if(arrow.visible){
        const direction=new T.Vector3(dir[0],dir[1],0),len=.16+force/160;
        const [tip,shaft]=arrow.children;
        arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
        arrow.position.fromArray(center).addScaledVector(direction,-.14);
        shaft.scale.y=len;
        shaft.position.y=-.14-len/2;
        tip.material.color.set(applied?0xff6532:0xffb984);
        tip.material.opacity=applied?1:lag<=0?.68:Math.max(0,(180-lag)/190);
      }
    }
    if(pivots)for(let i=0;i<pivots.length;i++)pivots[i].position.fromArray(frame.pivots,3*i);
    for(const [i,obj] of objects){
      const a=i*9,b=i*3;
      obj.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
    }
    if(!manual){
      const target=vec(settings.target),eye=vec(settings.eye);
      if(settings.start){
        const s=T.MathUtils.smoothstep(parseFloat(frame.time),0,settings.start.duration??.52);
        target.lerp(vec(settings.start.target),1-s);eye.lerp(vec(settings.start.eye),1-s);
      }
      // A high release can start above the nominal hand camera. Fit the
      // current ends of the pen and the palm until the hand has caught it.
      if(falling && parseFloat(frame.time)<.45){
        const i=falling.i, z=p[3*i+2];
        const rise=Math.max(0,z-.17);
        const ray=eye.clone().sub(target).normalize();
        const right=camera.up.clone().cross(ray).normalize();
        const above=ray.clone().cross(right);
        const tan=Math.tan(camera.fov*PI/360);
        let radius=eye.distanceTo(target)+rise*.69;
        target.z+=rise*.51;
        const offset=new T.Vector3(p[i*3],p[i*3+1],z).sub(target);
        const axis=new T.Vector3(R[9*i+2],R[9*i+5],R[9*i+8]);
        for(const sign of [-1,1]){
          const tip=offset.clone().addScaledVector(axis,sign*falling.size[1]);
          const dy=tip.dot(above), dx=tip.dot(right);
          const margin=falling.size[0]*1.3;
          const fy=(Math.abs(dy)+margin)/(dy>0?.72:.86);
          const fx=(Math.abs(dx)+margin)/(.88*camera.aspect);
          radius=Math.max(radius,tip.dot(ray)+Math.max(fx,fy)/tan/scale);
        }
        eye.copy(target).addScaledVector(ray,radius);
      }
      controls.target.copy(target);camera.position.copy(eye.sub(target).multiplyScalar(scale).add(target));
    }
    if(settings.follow){
      followFloor?.(xy,frame.reset);
      const target=vec(settings.target).add(new T.Vector3(xy[0],xy[1],0));
      camera.position.add(target.clone().sub(controls.target));controls.target.copy(target);
    }
    controls.update();render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    scale=Math.max(1,(settings.fit||1.14)/camera.aspect);
    pose(current);
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();
  return {pose,home,destroy(){
    observer.disconnect();controls.dispose();scene.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      o.shadow?.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();
    });
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
