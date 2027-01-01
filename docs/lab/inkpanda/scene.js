// Draw the integrated MuJoCo poses. The orbit camera never feeds the policy.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const v=(...xyz)=>new T.Vector3(...xyz);
function primitive(g,meshes) {
  const [x,y,z]=g.size;
  if(g.type===7)return meshes[g.mesh];
  if(g.type===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(g.type===5)return new T.CylinderGeometry(x,x,2*y,32).rotateX(Math.PI/2);
  if(g.type===3)return new T.CapsuleGeometry(x,2*y,6,16).rotateX(Math.PI/2);
  if(g.type===2)return new T.SphereGeometry(x,24,16);
  throw Error('Unexpected geometry '+g.type);
}

export function viewer(canvas,paper,signal,pause){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)return null;
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.setPixelRatio(Math.min(1.75,devicePixelRatio||1));
  renderer.setClearColor(0x263834);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.002,6);
  scene.fog=new T.Fog(0x263834,1.8,3.3);
  cam.up.set(0,0,1);
  cam.position.set(.95,.6,.8);
  const orbit=new OrbitControls(cam,canvas);
  orbit.minDistance=.08;
  orbit.maxDistance=2.9;
  orbit.maxPolarAngle=Math.PI*.485;
  orbit.target.set(0,0,.2);
  orbit.update();
  const sun=new T.DirectionalLight(0xfff4df,1.55);
  sun.position.set(.56,-.5,1.26);sun.target.position.set(.03,.14,.06);
  sun.castShadow=true;
  const shadow=sun.shadow;
  Object.assign(shadow.camera,{near:.18,far:2.8,left:-.66,right:.66,bottom:-.66,top:.66});
  shadow.camera.updateProjectionMatrix();shadow.mapSize.set(1024,1024);
  shadow.bias=-.00014;shadow.normalBias=.00045;shadow.radius=1.5;
  const edge=new T.DirectionalLight(0xb3edff,1.12);
  edge.position.set(-.55,.72,.41);
  scene.add(sun,sun.target,edge,new T.HemisphereLight(0xf0f7ff,0xb9c6bd,1.24));

  const owned=new Set(),groups=[];
  const own=obj=>{owned.add(obj);return obj};
  const map=own(new T.CanvasTexture(paper));
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  let current=null,free=false,preset='auto',previous='',w=0,h=0,pen=0;
  function build({names,meshes,parts}){
    if(groups.length)return;
    pen=names.indexOf('pen');
    for(const name of names){
      const group=new T.Group();
      group.name=name;
      groups.push(group);
      scene.add(group);
    }
    const surfaces=meshes.map(g=>{
      if(!g)return null;
      const geo=own(new T.BufferGeometry());
      geo.setAttribute('position',new T.Float32BufferAttribute(g.v,3));
      geo.setIndex(new T.BufferAttribute(g.f,1));
      geo.computeVertexNormals();
      return geo;
    });
    for(const g of parts){
      const geo=own(primitive(g,surfaces));
      const sheet=g.name==='paper',table=g.name==='table',marker=g.body===pen;
      const [r,b,c,alpha]=g.color;
      let color=new T.Color().setRGB(r,b,c,T.SRGBColorSpace);
      if(table)color.setHex(0x967963);
      if(sheet)color.setHex(0xffffff);
      const mat=own(new T.MeshStandardMaterial({
        color,roughness:table||sheet ? .96:marker ? .38:.53,
        metalness:g.name==='pen_cone_geom' ? .68:g.body===0?0:.11,
        transparent:alpha<1,opacity:alpha,
        ...(sheet?{map}:{}),
      }));
      const mesh=new T.Mesh(geo,mat);
      mesh.position.fromArray(g.pos);
      const [qw,qx,qy,qz]=g.quat;
      mesh.quaternion.set(qx,qy,qz,qw);
      mesh.updateMatrix();mesh.matrixAutoUpdate=false;
      mesh.castShadow=!sheet&&g.body!==0;
      mesh.receiveShadow=true;
      groups[g.body].add(mesh);
    }
    // A simple studio floor, far below the writing surface.
    const ground=new T.Mesh(own(new T.PlaneGeometry(10,10)),own(new T.MeshStandardMaterial({color:0x304841,roughness:.94})));
    ground.position.z=-.3652;
    ground.receiveShadow=true;
    scene.add(ground);
  }
  function draw(){if(w&&h&&current&&canvas.isConnected)renderer.render(scene,cam)}
  function focus(force=false){
    if(!current||free)return;
    const s=current;
    const mode=preset!=='auto'?preset:s.done?'desk':
      s.stage==='write'?'paper':s.stage==='lower'||s.stage==='close'||s.stage==='hold'||s.stage==='lift'?'grip':'arm';
    if(mode===previous&&mode!=='grip'&&!force)return;
    previous=mode;
    const target=v(.03,.014,.25),offset=v(-.87,.96,.65);
    if(mode==='grip'){
      target.copy(groups[pen].position);
      target.z+=.002;
      offset.set(-.081,.302,.124);
    }else if(mode==='paper'){
      target.set(-.002,.188,.075);
      offset.set(-.27,.55,.28);
    }else if(mode==='desk'){
      target.set(0,.2,.008);
      offset.set(0,-.001,.586);
    }
    const landscape=mode==='arm'?1.07:1.23;
    cam.position.copy(target).add(offset.multiplyScalar(Math.max(1,landscape/cam.aspect)));
    orbit.target.copy(target);
    orbit.update();
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(width<=0||height<=0||w===width&&h===height)return;
    w=width;h=height;renderer.setSize(w,h,false);cam.aspect=w/h;
    cam.updateProjectionMatrix();focus(true);draw();
  }
  function paint(s,dirty){
    if(!s?.frame)return;
    if(!groups.length)build(s.start.scene);
    if(!dirty&&s.frame===current?.frame&&s.stage===current?.stage&&s.done===current?.done)return;
    current=s;
    if(dirty)map.needsUpdate=true;
    const q=s.frame,n=groups.length;
    for(let i=0;i<n;i++){
      const k=3*n+4*i,g=groups[i];
      g.position.fromArray(q,3*i);
      g.quaternion.set(q[k+1],q[k+2],q[k+3],q[k]);
    }
    resize();focus();draw();
  }
  orbit.addEventListener('start',()=>{free=true;pause()});
  orbit.addEventListener('change',()=>{if(free)draw()});
  const ro=new ResizeObserver(resize);
  ro.observe(canvas);
  signal.addEventListener('abort',()=>{
    ro.disconnect();orbit.dispose();shadow.dispose?.();
    for(const o of owned)o.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {paint,set(mode){preset=mode;free=false;previous='';focus(true);draw()},
    clear(){current=null;previous='';renderer.clear()}};
}
