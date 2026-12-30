// Inspection view only. The controller input is rasterized separately in sensor.c.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const turn=Math.PI/2;
const armParts=new Set(['arm_base','turret','upper_arm','forearm','wrist_pitch_link','gripper_base','finger_left','finger_right']);
function shape({type,size:[a,b,c]}){
  switch(type){
    case 2:return new T.SphereGeometry(a,32,24);
    case 3:return new T.CapsuleGeometry(a,2*b,12,40).rotateX(turn);
    case 4:return new T.SphereGeometry(1,40,26).scale(a,b,c);
    case 5:return new T.CylinderGeometry(a,a,2*b,48).rotateX(turn);
    case 6:return new T.BoxGeometry(2*a,2*b,2*c);
    default:throw Error('Unsupported primitive '+type);
  }
}
// Linear studio reflections for the metal joints. No scene textures enter the policy.
function softboxes(){
  const w=256,h=128,data=new Float32Array(4*w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const key=x>8&&x<34&&y>25&&y<109?6.6:0;
    const edge=x>174&&x<187&&y>20&&y<105?4.8:0;
    const top=x>65&&x<154&&y>74&&y<95?3.4:0;
    const a=.045+key+top;
    data.set([a+.48*edge,a+edge*.79,a+.028+edge,1],4*(w*y+x));
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true;
  return tex;
}

function finish(s,[r,g,b,opacity],envMap){
  const arm=armParts.has(s.body),lit=s.name.includes('rail_led')||s.name==='pedestal_ring';
  const pads=s.name.includes('pad_')||s.name.includes('lip_');
  const color=new T.Color().setRGB(r,g,b,T.SRGBColorSpace);
  if(arm&&!lit)color.multiplyScalar(pads?2.25:2.68);
  return new T.MeshStandardMaterial({color,metalness:arm&&!pads?.51:.04,
    envMap:arm?envMap:null,envMapIntensity:pads?.33:.83,
    roughness:arm&&!pads?.32:.59,transparent:opacity<1,opacity,depthWrite:opacity>=1,
    emissive:lit?color:0,emissiveIntensity:.65});
}

function table(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#19222f';g.fillRect(0,0,256,256);
  g.fillStyle='#17202b';g.fillRect(0,0,128,128);g.fillRect(128,128,128,128);
  g.fillStyle='#293544';g.fillRect(0,0,256,2);g.fillRect(0,0,2,256);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.setScalar(12*1.8);
  map.offset.set(.2,.2);map.anisotropy=4;
  const plane=new T.PlaneGeometry(1.8,1.8,32,32);
  const attr=plane.attributes.position,v=[];
  for(let i=0;i<attr.count;i++){
    const r=Math.hypot(attr.getX(i),attr.getY(i));
    const a=.35+.65*Math.exp(-2.4*r*r);
    v.push(a,a,a);
  }
  plane.setAttribute('color',new T.Float32BufferAttribute(v,3));
  const m=new T.Mesh(plane,new T.MeshStandardMaterial({map,roughness:.89,vertexColors:true}));
  m.receiveShadow=true;return m;
}

export function hlStage(view,initial){
  const {task,colors}=initial.camera,zh=document.documentElement.lang.startsWith('zh');
  const scene=new T.Scene();
  scene.background=new T.Color(0x141e25);scene.fog=new T.Fog(0x141e25,1.24,1.91);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';
  const choose=document.createElement('button');choose.type='button';choose.className='hl3550-view';
  Object.assign(choose.style,{position:'absolute',inset:(task===3?'46':'10')+'px 10px auto auto',
    color:'#cfdae0',background:'#182529ef',border:'1px solid #52655f',borderRadius:'7px',padding:'5px 8px',
    fontSize:'11px',lineHeight:'1.3',cursor:'pointer'});
  choose.title=zh?'切换近景、全景、俯视和跟随视角':'Cycle close, full arm, overhead and follow views';
  view.replaceChildren(canvas,choose);
  const camera=new T.PerspectiveCamera(40,1,.004,4);camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.11;orbit.maxDistance=1.6;orbit.maxPolarAngle=turn*.987;
  const actors=[],env=renderer.extensions.has('EXT_color_buffer_float')?softboxes():null;
  scene.add(table());
  for(const s of initial.shapes){
    const col=colors[s.i];
    if(col[3]===0)continue;
    const mesh=new T.Mesh(shape(s),finish(s,col,env));
    mesh.name=s.name;mesh.matrixAutoUpdate=false;
    mesh.castShadow=col[3]>.9;mesh.receiveShadow=true;
    scene.add(mesh);actors.push([s.i,mesh]);
  }
  const fill=new T.HemisphereLight(0xf6faff,0xc7d7f7,1.53);
  fill.position.set(0,0,1);
  const sun=new T.DirectionalLight(0xfff6ea,2.14);
  sun.position.set(.38,-.2,1.25);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-.52,right:.52,bottom:-.53,top:.49,near:.29,far:2.15});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias=.0005;sun.shadow.bias=-.00016;
  const rim=new T.DirectionalLight(0x85c7ff,2.1);rim.position.set(-.56,-.52,.48);
  const light=new T.DirectionalLight(0xffeff0,.73);light.position.set(.27,-.28,.43);
  scene.add(sun,sun.target,rim,light,fill);
  const render=()=>renderer.render(scene,camera);
  // The framing follows the measured reach until the hand enters the work area.
  // Selecting a fixed view or using the mouse takes priority until Home.
  const palm=3*initial.shapes.find(s=>s.name==='palm_bar').i;
  const rest=new T.Vector3().fromArray(initial.pos,palm),hand=new T.Vector3();
  const full=[[0,-.135,.266],[.846,.611,.733]];
  const close=task===0?[[0,.012,.059],[.339,-.263,.441]]:
    [[0,-.028,.080],[.335,.420,.385]];
  const top=[[0,.01,.028],[0,-.001,.81]];
  let selected=0,manual=false,reach=0;
  function frame(){
    if(selected===0){
      const a=reach*reach*(3-2*reach);
      orbit.target.fromArray(full[0]).lerp(hand.fromArray(close[0]),a);
      camera.position.fromArray(full[1]).lerp(hand.fromArray(close[1]),a);
    }else{
      const [look,eye]=[null,close,full,top][selected];
      orbit.target.fromArray(look);camera.position.fromArray(eye);
    }
    camera.position.sub(orbit.target).multiplyScalar(Math.max(1,1.05/camera.aspect)).add(orbit.target);
    orbit.update();render();
  }
  function preset(k){
    selected=k;manual=false;
    choose.textContent=(zh?['近景','全景','俯视','跟随']:['Close','Full arm','Top','Follow'])[k];
    frame();
  }
  choose.onclick=()=>preset((selected+1)%4);
  orbit.addEventListener('start',()=>{manual=true});
  orbit.addEventListener('change',render);
  function pose({pos:p,rot:r,reset}){
    for(const [id,mesh] of actors){
      const a=id*9,b=id*3;
      mesh.matrix.set(r[a],r[a+1],r[a+2],p[b],r[a+3],r[a+4],r[a+5],p[b+1],
        r[a+6],r[a+7],r[a+8],p[b+2],0,0,0,1);
      mesh.matrixWorldNeedsUpdate=true;
    }
    const prev=reach;
    reach=Math.max(reset?0:reach,Math.min(1,hand.fromArray(p,palm).distanceTo(rest)/.115));
    if(!manual&&selected===0&&prev!==reach)frame();else render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(manual)render();else preset(selected);
  }
  pose(initial);
  const obs=new ResizeObserver(resize);obs.observe(view);resize();
  return {pose,home:()=>preset(0),destroy(){
    obs.disconnect();orbit.removeEventListener('change',render);orbit.dispose();
    scene.traverse(o=>{
      o.shadow?.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();
    });
    env?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();choose.remove();
  }};
}
