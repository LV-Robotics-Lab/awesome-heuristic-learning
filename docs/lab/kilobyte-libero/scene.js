import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// This is the exact quantized arm shared by the robosuite examples.
function armMeshes(bytes){
  const n=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(4,n+4)));
  return unpack([meta,bytes.subarray(4+((n+3)&~3))]);
}
function unpack([meta,bytes]){
  const mesh={},data=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
  let off=0;
  for(const [key,{n,f,lo,step}] of Object.entries(meta)){
    const xyz=new Float32Array(n*3),ix=new Uint16Array(f*3);
    for(let k=0;k<3;k++){
      let a=0;
      for(let j=0;j<n;j++){
        a=(a+data[off++])&65535;
        xyz[j*3+k]=lo[k]+step[k]*a;
      }
    }
    let a=0;
    for(let j=0;j<ix.length;j++){
      a=(a+data[off++])&65535;
      if(a>=n)throw Error('Panda mesh index outside array');
      ix[j]=a;
    }
    mesh[key]={xyz,ix};
  }
  if(off!==data.length)throw Error('Panda visual layout mismatch');
  return mesh;
}

function place(mesh,{pos,quat:[w,x,y,z]}){
  mesh.position.fromArray(pos);mesh.quaternion.set(x,y,z,w);
}
function geometry(s,arm){
  if(s.mesh){
    const g=new T.BufferGeometry(),m=arm[s.mesh];
    g.setAttribute('position',new T.BufferAttribute(m.xyz,3));
    g.setIndex(new T.BufferAttribute(m.ix,1));
    g.computeVertexNormals();
    return g;
  }
  const [x,y,z]=s.size;
  if(s.kind===5)return new T.CylinderGeometry(x,x,y*2,48).rotateX(Math.PI/2);
  if(s.kind===6)return new T.BoxGeometry(x*2,y*2,z*2);
  throw Error('Unexpected desk shape '+s.kind);
}
function add(root,g,color,shiny=12){
  const mesh=new T.Mesh(g,new T.MeshPhongMaterial({color,shininess:shiny,specular:0x303233}));
  mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  return mesh;
}
// Deterministic display-only veneer. No camera or controller input uses this.
function grain(){
  const w=512,h=256,pixels=new Uint8Array(w*h*4);
  let seed=83;
  function noise(){seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}
  const strips=Array.from({length:h},()=>noise()-.5);
  for(let u=0;u<w;u++){
    const a=2*Math.PI*u/w;
    for(let v=0;v<h;v++){
      const b=2*Math.PI*v/h,phase=b+.031*Math.sin(2*b+a)+.025*Math.sin(7*b-2*a)+.014*Math.sin(15*b+3*a);
      const y=(phase*h/(2*Math.PI)+h)%h,x=Math.floor(y);
      const tint=strips[x]*(1-y+x)+strips[(x+1)%h]*(y-x);
      const intensity=227+18*tint+5*Math.sin(39*phase)+5*Math.sin(7*phase)+4*(noise()-.5);
      const i=(v*w+u)*4;pixels[i]=intensity+3;pixels[i+1]=intensity;pixels[i+2]=intensity-2;pixels[i+3]=255;
    }
  }
  const map=new T.DataTexture(pixels,w,h);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.generateMipmaps=true;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}
function desk(root,spec,bytes){
  const arm=armMeshes(bytes),veneer=grain(),table=veneer.clone();
  table.repeat.set(2,5);table.needsUpdate=true;
  const bodies=spec.bodies.map(()=>new T.Group());root.add(...bodies);
  for(const s of spec.shapes){
    const b=s.body;
    if(b===spec.book){
      // Keep the book's outside dimensions. Its covers and pages are visual.
      const [x,y,z]=s.size,g=new T.Group();
      place(g,s);bodies[b].add(g);
      add(g,new T.BoxGeometry(2*x-.003,2*y-.003,2*z-.003),0xffefd5);
      for(const side of [-1,1]){
        add(g,new T.BoxGeometry(.0015,2*y,2*z),0x203040).position.x=side*(x-.00075);
        const stripe=add(g,new T.BoxGeometry(.0003,2*y,.004),0xeabc75);
        stripe.position.set(side*(x+.00005),0,-z+.015);
      }
      add(g,new T.BoxGeometry(2*x,.003,2*z),0x283643).position.y=-y+.0015;
      continue;
    }
    const color=s.rgb?new T.Color(...s.rgb).convertSRGBToLinear():
      b===1?0xdfb787:b===24?(s.pos[0]>.039?0xf4b641:0xf0e5d4):b===25?(s.pos[2]<.01?0x633a2a:0x895642):0x42505a;
    const m=add(bodies[b],geometry(s,arm),color,s.mesh?32:b===24?40:5);
    if(b===1){m.castShadow=false;m.material.map=table}
    if(b===25)m.material.map=veneer;
    place(m,s);
  }
  return bodies;
}
export function scene(canvas,{spec,arm},signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const root=new T.Scene(),cam=new T.PerspectiveCamera(37,1,.012,9);
  root.background=new T.Color(0xd0dde3);
  cam.up.set(0,0,1);
  const bodies=desk(root,spec,arm);
  const hemi=new T.HemisphereLight(0xeff7ff,0xc0bcb5,1.62);
  hemi.position.set(0,0,2);
  const key=new T.DirectionalLight(0xfff9ed,1.89);
  key.target.position.set(-.4,0,.9);key.position.set(1,.85,3.9);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.0008;key.shadow.bias=-.00016;
  Object.assign(key.shadow.camera,{near:.5,far:6,left:-.8,right:.8,top:.8,bottom:-.8});
  const rim=new T.DirectionalLight(0xd2efff,.75);rim.position.set(-1.8,-1.8,2.1);
  root.add(key,key.target,hemi,rim);
  // LIBERO extends just the lower Z bound by 10 mm.
  const [x,y,z]=spec.half;
  const box=new T.BoxGeometry(2*x,2*y,2*z+.01);
  const target=new T.LineSegments(new T.EdgesGeometry(box),new T.LineBasicMaterial({
    color:0x00eec2,transparent:true,opacity:.86,depthTest:false,depthWrite:false
  }));
  target.renderOrder=9;root.add(target);box.dispose();
  const dot=new T.Mesh(new T.SphereGeometry(.0055,16,12),new T.MeshBasicMaterial({
    color:0xff551c,depthTest:false,transparent:true,depthWrite:false
  }));
  dot.renderOrder=10;root.add(dot);
  const controls=new OrbitControls(cam,canvas);
  controls.minDistance=.15;controls.maxDistance=2.8;
  let manual=false,k=0,ready=false;
  const at=new T.Vector3(),wide=new T.Vector3(.96,-.81,.70),close=new T.Vector3(.36,-.24,.34);
  function frame(){
    if(manual)return;
    const approach=T.MathUtils.smoothstep(k,16,52);
    const carry=T.MathUtils.smoothstep(k,99,145);
    const settle=T.MathUtils.smoothstep(k,145,214);
    const book=bodies[spec.book].position.clone();book.z+=.113;
    book.x=T.MathUtils.clamp(book.x,-.6,-.18);book.y=T.MathUtils.clamp(book.y,-.25,.25);
    book.z=T.MathUtils.clamp(book.z,.98,1.24);
    at.set(-.403,0,1.166).lerp(book,approach).lerp(target.position.clone().add(new T.Vector3(0,0,.045)),carry);
    controls.target.copy(at);
    cam.position.copy(wide).lerp(close,.64*approach+.36*settle).add(at);
    controls.update();
  }
  function draw(){if(ready&&!signal.aborted)renderer.render(root,cam)}
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(manual)draw()});
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h){
      renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=cam.aspect<1.25?44:37;
      cam.updateProjectionMatrix();draw();
    }
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  signal.addEventListener('abort',()=>{
    observer.disconnect();controls.dispose();root.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    renderer.dispose();
  },{once:true});
  return {
    home(){manual=false;frame();draw()},
    update(pose,tick,meta,inside){
      ready=true;k=tick;
      for(let i=0;i<bodies.length;i++){
        const j=3*spec.nb+4*i;
        bodies[i].position.fromArray(pose,3*i);
        bodies[i].quaternion.set(pose[j+1],pose[j+2],pose[j+3],pose[j]);
      }
      target.position.fromArray(meta.position).multiplyScalar(.001);target.position.z-=.005;
      dot.position.copy(bodies[spec.book].position);
      dot.material.color.set(inside?0x45ffab:0xff541d);
      frame();draw();
    }
  };
}
