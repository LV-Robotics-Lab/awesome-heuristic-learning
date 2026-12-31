// Independent inspection view. Every mesh and rigid transform comes from the
// simulation. Inspection colors and room lights never enter either sensor.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const xyz=(...p)=>new T.Vector3(...p);
const focusColors={bar:0xff813a,flat:0xff8b38,tall:0x48affb,peg:0xfff7dd,slots:0xebf0fb};

export function viewer(canvas,signal,pause){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)return {available:false,paint(){},set(){},shade(){},resize(){}};
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.setClearColor(0x172b2b);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.07;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(33,1,.003,3.2);
  cam.up.set(0,0,1);cam.position.set(.59,-.66,.51);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enableDamping=false;orbit.minDistance=.068;orbit.maxDistance=1.8;
  orbit.maxPolarAngle=Math.PI*.496;
  orbit.target.set(.15,0,.14);orbit.update();
  const key=new T.DirectionalLight(0xfff6e5,2.2);
  key.position.set(.6,.32,.92);key.target.position.set(.14,0,.06);key.castShadow=true;
  const shadow=key.shadow;
  Object.assign(shadow.camera,{near:.1,far:2,left:-.53,right:.53,bottom:-.5,top:.5});
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(1536,1536);shadow.bias=-.00024;shadow.normalBias=.0004;shadow.radius=1.6;
  const rim=new T.DirectionalLight(0xe6f5ff,1.06);
  rim.position.set(-.4,-.45,.4);
  scene.add(key,key.target,rim,new T.HemisphereLight(0xeefaff,0x98afa5,1.42));
  let bodies=[],names=[],material=[],geoms=[],asset,sample,preset='overview',drag=false,tint=true;
  let width=0,height=0;
  function clear(){
    for(const o of bodies)scene.remove(o);
    for(const g of geoms)g.dispose();
    for(const m of material)m.dispose();
    bodies=[];geoms=[];material=[];
  }
  function build(spec){
    clear();asset=spec;names=spec.names;
    bodies=names.map(()=>{
      const body=new T.Group();scene.add(body);body.matrixAutoUpdate=false;return body;
    });
    for(const p of spec.parts){
      const [start,end,first,last]=p.range,id=p.body,name=names[id];
      const geometry=new T.BufferGeometry();
      const buf=new T.InterleavedBuffer(spec.vertices.slice(start*6,end*6),6);
      geometry.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));
      geometry.setAttribute('normal',new T.InterleavedBufferAttribute(buf,3,3));
      const idx=spec.indices.slice(first*3,last*3);
      for(let i=0;i<idx.length;i++)idx[i]-=start;
      geometry.setIndex(new T.BufferAttribute(idx,1));
      geoms.push(geometry);
      const color=new T.Color().setRGB(...p.rgba.slice(0,3),T.SRGBColorSpace);
      const board=p.id===0&&id===0;
      const mat=new T.MeshStandardMaterial({color,roughness:board?.92:.66,metalness:.015});
      mat.userData.natural=color;
      const accent=board?0x226c6c:focusColors[name];
      mat.userData.accent=accent?new T.Color(accent):color;
      mat.color.copy(tint?mat.userData.accent:color);material.push(mat);
      const mesh=new T.Mesh(geometry,mat);
      mesh.position.fromArray(p.pos);
      mesh.quaternion.set(p.quat[1],p.quat[2],p.quat[3],p.quat[0]);
      mesh.castShadow=!board;mesh.receiveShadow=true;mesh.updateMatrix();mesh.matrixAutoUpdate=false;
      bodies[id].add(mesh);
    }
  }
  function render(){if(asset&&width&&height&&canvas.isConnected)renderer.render(scene,cam)}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(w===width&&h===height)return;
    width=w;height=h;renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();render();
  }
  function focus(){
    if(!sample)return;
    const slot=sample.targets.slots,peg=sample.targets.peg;
    const origin=slot||peg;
    const aim=xyz(.13,.003,.133),offset=xyz(.36,-.535,.304);
    if(!drag&&origin&&sample.placed&&(preset==='near'||preset==='top')){
      const target=xyz(...origin);
      const active=xyz(...(sample.targets[sample.ring]||sample.targets.flat||sample.targets.bar));
      // Fit the active part and its destination, from first grasp to release.
      // Keep the frame tight once the horizontal gap has closed.
      const span=target.distanceTo(active);
      aim.copy(target).lerp(active,.5);
      aim.z=Math.max(.041,aim.z+.016);
      if(preset==='top')offset.set(-.001,-.0001,Math.max(.235,2.0*span+.132));
      else offset.set(.155,-.182,.137).setLength(Math.max(.255,1.98*span+.119));
    }
    if(!drag&&preset==='tool'){
      // The physical pads are shortened for rings, so follow their actual
      // loaded geometry instead of a fixed point relative to the wrist.
      aim.set(0,0,0);
      for(const p of sample.scene.pads)aim.add(xyz(...p.center).applyMatrix4(bodies[p.body].matrix));
      aim.multiplyScalar(.5);
      offset.set(.162,.142,.092);
    }
    if(!drag){
      orbit.target.copy(aim);
      cam.position.copy(aim).add(offset.multiplyScalar(Math.max(1,1.13/cam.aspect)));
      orbit.update();
    }
  }
  function paint(s,force=false){
    if(!s)return;
    const changed=s.scene!==asset;
    if(!changed&&!force&&s.pose===sample?.pose&&s.ring===sample?.ring)return;
    if(changed){build(s.scene);drag=false}
    sample=s;
    const {pos:p,rot:r}=s.pose;
    for(let i=0;i<bodies.length;i++){
      const j=i*3,k=i*9,b=bodies[i];
      b.matrix.set(r[k],r[k+1],r[k+2],p[j],r[k+3],r[k+4],r[k+5],p[j+1],
        r[k+6],r[k+7],r[k+8],p[j+2],0,0,0,1);
      b.matrixWorldNeedsUpdate=true;
    }
    resize();focus();render();
  }
  function shade(value){
    tint=value;
    for(const m of material)m.color.copy(tint?m.userData.accent:m.userData.natural);
    render();
  }
  orbit.addEventListener('start',()=>{drag=true;pause()});
  orbit.addEventListener('change',()=>{if(drag)render()});
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();clear();orbit.dispose();shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {available:true,paint,resize,shade,set(name){preset=name;drag=false;focus();render()}};
}
