// Independent inspection view. The Python policy only gets the separate
// fixed calibration camera in sensor.js. Orbit controls never change that image.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const v=(...p)=>new T.Vector3(...p);

function texture({pixels,w,h},repeat){
  const bytes=new Uint8Array(w*h*4);
  for(let i=0,j=0;i<pixels.length;){
    bytes[j++]=pixels[i++];bytes[j++]=pixels[i++];bytes[j++]=pixels[i++];bytes[j++]=255;
  }
  const map=new T.DataTexture(bytes,w,h,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(repeat,repeat);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

export function viewer(canvas,signal,pause){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)return null;
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.setClearColor(0x1c2927);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.004,4);
  scene.fog=new T.Fog(0x253633,1.15,2);
  cam.up.set(0,0,1);cam.position.set(.4,-.6,.5);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enableDamping=false;
  orbit.minDistance=.09;orbit.maxDistance=1.85;
  orbit.maxPolarAngle=.478*Math.PI;
  orbit.target.set(.13,.02,.08);orbit.update();
  const sun=new T.DirectionalLight(0xfff5e6,1.53);
  sun.position.set(.54,-.44,1.2);sun.target.position.set(.16,0,.02);
  sun.castShadow=true;
  const shadow=sun.shadow;
  Object.assign(shadow.camera,{near:.09,far:2.5,left:-.55,right:.55,bottom:-.55,top:.55});
  shadow.camera.updateProjectionMatrix();shadow.mapSize.set(1024,1024);
  shadow.bias=-.00019;shadow.normalBias=.00043;shadow.radius=1.4;
  const edge=new T.DirectionalLight(0xb6e7ff,.84);edge.position.set(-.55,.65,.3);
  scene.add(sun,sun.target,edge,new T.HemisphereLight(0xeaf6ff,0xbfcac4,1.18));

  const owned=new Set(),bodies=[];
  const own=obj=>{owned.add(obj);return obj};
  let current=null,spec=null,free=false,preset='arm',w=0,h=0;
  function clear(){
    for(const b of bodies)scene.remove(b);
    for(const x of owned)x.dispose();
    owned.clear();bodies.length=0;
    current=null;spec=null;
  }
  function build(start){
    clear();
    spec=start.scene;free=false;
    const [foam,wood]=start.textures.map((d,i)=>own(texture(d,i||spec.pa?1:2)));
    for(const name of spec.names){
      const body=new T.Group();body.name=name;body.matrixAutoUpdate=false;
      bodies.push(body);scene.add(body);
    }
    const geometry=spec.meshes.map(m=>{
      const geo=own(new T.BufferGeometry());
      geo.setAttribute('position',new T.BufferAttribute(m.vertices,3));
      geo.setIndex(new T.BufferAttribute(m.faces,1));geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return geo;
    });
    for(const g of spec.parts){
      const geo=g.mesh>=0?geometry[g.mesh]:own(new T.BoxGeometry(...g.size.map(x=>2*x)));
      const map=g.name===(spec.pa?'EPE':'white_board')?foam:g.name===(spec.pa?'desk':'desk_floor')?wood:null;
      const letter=g.body>=(spec.pa?8:10),top=letter&&(spec.pa?!g.name:g.name.includes('_top_'));
      const color=new T.Color().setRGB(...g.rgba.slice(0,3),T.SRGBColorSpace);
      const mat=own(new T.MeshStandardMaterial({
        color:map?0xf6f5f3:color,map,metalness:letter||map?0:.22,
        roughness:map ? .96 : top ? .54 : letter ? .87 : .55
      }));
      const mesh=new T.Mesh(geo,mat);
      mesh.position.fromArray(g.pos);
      const [w,x,y,z]=g.quat;mesh.quaternion.set(x,y,z,w);
      mesh.updateMatrix();mesh.matrixAutoUpdate=false;
      mesh.castShadow=!map;mesh.receiveShadow=true;
      bodies[g.body].add(mesh);
    }
  }
  function render(){if(current&&w&&h&&canvas.isConnected)renderer.render(scene,cam)}
  function focus(){
    if(free||!current)return;
    const t=v(.115,0,.102),offset=v(.425,-.49,.47);
    if(preset==='top'){
      t.set(.193,0,.018);offset.set(-.0001,0,.598);
    }else if(preset==='grip'){
      const label=current.plan?.label||current.decision?.letter;
      const id=label?spec.names.indexOf(spec.pa?label:'letter_'+label):-1;
      if(id>=0){
        t.setFromMatrixPosition(bodies[id].matrix);t.z+=.026;
        offset.set(.19,-.166,.14);
      }else{
        t.set(.165,0,.035);offset.set(.18,-.12,.503);
      }
    }
    cam.position.copy(t).add(offset.multiplyScalar(Math.max(1,1.14/cam.aspect)));
    orbit.target.copy(t);orbit.update();
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||w===width&&h===height)return;
    w=width;h=height;renderer.setSize(w,h,false);cam.aspect=w/h;
    cam.updateProjectionMatrix();focus();render();
  }
  function paint(s){
    if(!s)return;
    if(s.start.scene!==spec)build(s.start);
    if(current?.pose===s.pose&&current?.plan===s.plan&&current?.decision===s.decision)return;
    current=s;
    const {pos,rot}=s.pose;
    for(let i=0;i<bodies.length;i++){
      const k=9*i,j=3*i,g=bodies[i];
      g.matrix.set(rot[k],rot[k+1],rot[k+2],pos[j],
        rot[k+3],rot[k+4],rot[k+5],pos[j+1],rot[k+6],rot[k+7],rot[k+8],pos[j+2],0,0,0,1);
      g.matrixWorldNeedsUpdate=true;
    }
    resize();focus();render();
  }
  orbit.addEventListener('start',()=>{free=true;pause()});
  orbit.addEventListener('change',()=>{if(free)render()});
  const obs=new ResizeObserver(resize);obs.observe(canvas);
  signal.addEventListener('abort',()=>{
    obs.disconnect();clear();shadow.dispose();orbit.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {paint,clear,set(name){preset=name;free=false;focus();render()}};
}
