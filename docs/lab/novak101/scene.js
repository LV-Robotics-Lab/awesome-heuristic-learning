// This inspection camera never supplies RGB to the Python program. Every body
// uses the transform read by the scorer, with no display-side forward pass.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(...p)=>new T.Vector3(...p);
const basis=(s,id)=>{
  const k=id*9,j=id*3,m=s.pose.rot,p=s.pose.pos;
  return new T.Matrix4().set(m[k],m[k+1],m[k+2],p[j],m[k+3],m[k+4],m[k+5],p[j+1],
    m[k+6],m[k+7],m[k+8],p[j+2],0,0,0,1);
};
const pads=spec=>spec.parts.filter(g=>g.name==='finger'||g.name==='jaw');
const center=(s,p)=>vec(...p.pos).applyMatrix4(basis(s,p.body));

// Side or overhead projection in the moving part frame. Only measured pad centres
// and actual collision dimensions are plotted. The plot applies no forces.
export function cutaway(canvas,s,overhead=false){
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const x=y=>canvas.width*.5+y*3000,z=h=>canvas.height-11-h*3000;
  const vertical=p=>overhead?canvas.height*.5+p.x*3000:z(p.z);
  const toLocal=basis(s,s.scene.names.indexOf('white_part')).invert();
  for(const g of s.scene.proxies){
    const ear=g.name.startsWith('wp_ear'),touch=s.contacts.some(([name,pad])=>name===g.name&&['finger','jaw'].includes(pad));
    ctx.fillStyle=touch?'#ffb383':ear?'#70ceb3':'#536964';
    ctx.strokeStyle=touch?'#ffdeb2':ear?'#acf3d9':'#91aba3';
    ctx.lineWidth=2;
    const rect=[x(g.pos[1]-g.size[1]),z(g.pos[2]+g.size[2]),6000*g.size[1],6000*g.size[2]];
    if(overhead){
      rect[1]=canvas.height*.5+3000*(g.pos[0]-g.size[0]);
      rect[3]=6000*g.size[0];
    }
    ctx.fillRect(...rect);ctx.strokeRect(...rect);
  }
  for(const p of pads(s.scene)){
    const local=center(s,p).applyMatrix4(toLocal);
    if(Math.abs(local.y)>.055||local.z>.073||local.z<0||overhead&&Math.abs(local.x)>.037)continue;
    ctx.strokeStyle='#20130b';ctx.fillStyle='#ff9357';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(x(local.y),vertical(local),9,0,2*Math.PI);ctx.fill();ctx.stroke();
  }
}

export function viewer(canvas,texture,signal,pause){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)return {available:false,paint(){},set(){},hulls(){},clear(){}};
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.02;
  renderer.setClearColor(0x1c2b2b);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.003,3);
  cam.up.set(0,0,1);cam.position.set(.55,-.55,.43);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enableDamping=false;orbit.minDistance=.06;orbit.maxDistance=1.36;
  orbit.maxPolarAngle=Math.PI*.496;orbit.target.set(.12,.035,.14);orbit.update();
  const sun=new T.DirectionalLight(0xfff4e4,2.32);
  sun.position.set(.57,-.31,.94);sun.target.position.set(.14,0,.06);sun.castShadow=true;
  const shadow=sun.shadow;
  Object.assign(shadow.camera,{near:.1,far:2,left:-.44,right:.44,bottom:-.44,top:.44});
  shadow.camera.updateProjectionMatrix();shadow.mapSize.set(1024,1024);
  shadow.bias=-.0003;shadow.normalBias=.00043;shadow.radius=1.5;
  const rim=new T.DirectionalLight(0xc9efff,1.2);rim.position.set(-.42,.44,.38);
  scene.add(sun,sun.target,rim,new T.HemisphereLight(0xeaf6ff,0x929897,1.14));
  const map=new T.Texture(texture);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(2.5,2.5);map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());map.needsUpdate=true;
  const geos=new Set(),mats=new Set(),bodies=[],boxes=[],jaw=[];
  let robot,object,sample,hand=false,layer=false,preset='arm',w=0,h=0;
  function clear(){
    for(const b of bodies)scene.remove(b);
    for(const g of geos)g.dispose();
    for(const m of mats)m.dispose();
    geos.clear();mats.clear();
    bodies.length=boxes.length=jaw.length=0;
    sample=null;robot=null;object=null;
  }
  function place(mesh,g){
    mesh.position.fromArray(g.pos);
    const [w,x,y,z]=g.quat;mesh.quaternion.set(x,y,z,w);
    mesh.updateMatrix();mesh.matrixAutoUpdate=false;
    bodies[g.body].add(mesh);
  }
  function build(spec){
    clear();robot=spec;hand=false;
    for(const name of spec.names){
      const g=new T.Group();g.matrixAutoUpdate=false;g.name=name;bodies.push(g);scene.add(g);
    }
    const geometry=spec.meshes.map(m=>{
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(m.vertices,3));
      geo.setIndex(new T.BufferAttribute(m.faces,1));
      geo.computeVertexNormals();geo.computeBoundingSphere();geos.add(geo);return geo;
    });
    for(const p of spec.parts){
      const geo=p.mesh>=0?geometry[p.mesh]:new T.BoxGeometry(...p.size.map(x=>2*x));
      const desk=p.name==='desk',part=p.name==='white_part_visual';
      const color=new T.Color().setRGB(...p.rgba.slice(0,3),T.SRGBColorSpace);
      const mat=new T.MeshStandardMaterial({color,roughness:desk?.70:.66,metalness:.013,flatShading:true,map:desk?map:null});
      const mesh=new T.Mesh(geo,mat);
      if(part)object=mesh;
      if(p.name==='finger'||p.name==='jaw')jaw.push([mesh,p]);
      mesh.receiveShadow=true;mesh.castShadow=!desk;
      mats.add(mat);geos.add(geo);place(mesh,p);
    }
    for(const p of spec.proxies){
      const geo=new T.BoxGeometry(...p.size.map(x=>2*x)),edges=new T.EdgesGeometry(geo);
      const mat=new T.MeshStandardMaterial({color:0x54c8af,metalness:.05,roughness:.67});
      const wire=new T.LineBasicMaterial({color:0xd9fff1});
      const mesh=new T.Mesh(geo,mat),outline=new T.LineSegments(edges,wire);
      mesh.add(outline);mesh.castShadow=true;mesh.receiveShadow=true;
      mats.add(mat);mats.add(wire);geos.add(geo);geos.add(edges);
      boxes.push([mesh,p]);place(mesh,p);
    }
  }
  function visibility(){
    if(!object||!sample)return;
    object.visible=!layer;
    for(const [mesh,p] of boxes){
      mesh.visible=layer;
      const touching=sample.contacts.some(([a,b])=>a===p.name&&['finger','jaw'].includes(b));
      mesh.material.color.setHex(touching?0xff9a4a:p.name.startsWith('wp_ear')?0x68dab9:0x668984);
    }
    for(const [mesh,p] of jaw){
      const touching=sample.contacts.some(([,b])=>b===p.name);
      mesh.material.color.setHex(touching?0xff953e:0x3a4245);
    }
  }
  function render(){if(sample&&w&&h&&canvas.isConnected)renderer.render(scene,cam)}
  function focus(){
    if(hand||!sample)return;
    const s=sample,id=robot.names.indexOf('white_part'),part=basis(s,id),p=vec(0,0,.032).applyMatrix4(part);
    const pad=vec().setFromMatrixPosition(basis(s,robot.names.indexOf('target_pad')));
    const goal=vec(.117,.037,.115),offset=vec(.44,-.535,.292);
    if(preset==='jaw'){
      const a=pads(robot).map(v=>center(s,v));
      const grip=a[0].lerp(a[1],.5);
      goal.copy(p).lerp(grip,.32);
      // Looking across both lugs shows the gap. The frame follows the part
      // and widens automatically when a failed grasp leaves it on the desk.
      offset.set(.9,.47,.43).transformDirection(part).setLength(.223+1.46*Math.max(0,grip.distanceTo(p)-.043));
    }else if(preset==='top'){
      goal.copy(p).lerp(pad,.5);goal.z=.03;
      offset.set(-.0002,0,.327+1.3*p.distanceTo(pad));
    }
    cam.position.copy(goal).add(offset.multiplyScalar(Math.max(1,1.14/cam.aspect)));
    orbit.target.copy(goal);orbit.update();
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||w===width&&h===height)return;
    w=width;h=height;renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();focus();render();
  }
  function paint(s,force=false){
    if(!s)return;
    if(s.scene!==robot)build(s.scene);
    if(!force&&sample?.pose===s.pose)return;
    sample=s;
    for(let i=0;i<bodies.length;i++){
      bodies[i].matrix.copy(basis(s,i));bodies[i].matrixWorldNeedsUpdate=true;
    }
    visibility();resize();focus();render();
  }
  orbit.addEventListener('start',()=>{hand=true;pause()});
  orbit.addEventListener('change',()=>{if(hand)render()});
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();clear();map.dispose();orbit.dispose();shadow.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {available:true,paint,clear,set(name){hand=false;preset=name;focus();render()},
    hulls(show){layer=show;visibility();render()}};
}
